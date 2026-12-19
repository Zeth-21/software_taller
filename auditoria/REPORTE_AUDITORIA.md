# REPORTE MAESTRO DE AUDITORÍA TÉCNICA

> **Instrucción para el Auditor:** Actualiza la tabla de resumen y agrega los hallazgos detallados al cerrar cada área. Mantén la numeración secuencial de IDs (`AUD-001`, `AUD-002`, ...).

## Metadatos
- **Proyecto:** CarFix Pro — SGIT "AutoServicio Total" (`sgit-autoservicio-total`)
- **Stack Detectado:** Monorepo Turborepo `^2.5.4` + `pnpm@11.6.0` + TypeScript `^5.8.3` (`strict: true`, 0 `any`/`@ts-ignore`). Backend: Hono `^4.7.5` + `@hono/zod-openapi` + Zod `^3.24.2` + Drizzle ORM + `@upstash/redis` en Cloudflare Workers. Frontend: React `19` + Vite `6` + TailwindCSS `3` + React Query `5` + Leaflet `1.9.4` + PWA en Cloudflare Workers Static Assets (`carfixpro.dev` / `api.carfixpro.dev`).
- **Fecha de Auditoría:** 2026-12-19
- **Estado Global:** `COMPLETADA (0 P0 | 15 P1 | 16 P2 | 4 P3)`

---

## Scorecard por Área

| # | Área | Estado (`PASA` / `PARCIAL` / `CRÍTICO`) | P0 | P1 | P2 | P3 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| 01 | Descubrimiento y Arquitectura | `PARCIAL` | 0 | 3 | 2 | 1 |
| 02 | Base de Datos y Caché | `PARCIAL` | 0 | 2 | 3 | 1 |
| 03 | Backend y Resiliencia | `PARCIAL` | 0 | 3 | 2 | 0 |
| 04 | Frontend, UI/UX y Accesibilidad | `PARCIAL` | 0 | 1 | 3 | 1 |
| 05 | Ciberseguridad (AppSec) | `PARCIAL` | 0 | 2 | 1 | 1 |
| 06 | QA Extremo y Carga | `PARCIAL` | 0 | 2 | 2 | 0 |
| 07 | DevOps y Observabilidad | `PARCIAL` | 0 | 2 | 3 | 0 |
| — | **TOTAL GLOBAL** | **`PARCIAL`** | **0** | **15** | **16** | **4** |

---

## Definición de Severidades
- **P0 (Crítico / Bloqueante):** Fuga de datos, IDOR, pérdida/duplicación de dinero o registros, caída total del sistema, secretos expuestos. **Arreglar de inmediato.**
- **P1 (Alto):** Flujos rotos, fallos graves de rendimiento, falta de validación en servidor, errores 500 reproducibles, problemas severos en móvil. **Arreglar antes de escalar.**
- **P2 (Medio):** Deuda técnica relevante, estados UI incompletos (spinners en vez de skeletons), índices faltantes en tablas medianas, accesibilidad incompleta.
- **P3 (Bajo):** Mejoras estéticas, refactorizaciones menores, limpieza de código muerto.

---

## Registro Detallado de Hallazgos

### [AUD-001] Fallback inseguro de `JWT_SECRET` sin validación fail-fast al arranque
- **Área:** 01 - Descubrimiento y Arquitectura | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/index.ts:33`
- **Evidencia / Reproducción:** `const jwtSecret = env.JWT_SECRET ?? 'dev-super-secret-change-in-production-min-32-chars';`. Si el binding/secret `JWT_SECRET` falta en Cloudflare Workers, el Worker arranca igualmente firmando y validando JWTs con la clave pública de desarrollo escrita en el repositorio.
- **Impacto:** En caso de error de despliegue o rotación de secretos, cualquier atacante que lea el repositorio podría forjar tokens `ADMIN` válidos.
- **Solución recomendada:** Exigir `env.JWT_SECRET` (mínimo 32 caracteres y distinto del literal de desarrollo) cuando no sea entorno local, devolviendo `HTTP 500 Configuration Error` (mismo patrón fail-fast que `DATABASE_URL` en `apps/api/src/index.ts:80-90`).

### [AUD-002] Vulnerabilidades `HIGH` en dependencias runtime (`drizzle-orm`, `zod`) y `CRITICAL` en dev (`tinypool`)
- **Área:** 01 - Descubrimiento y Arquitectura | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `packages/db/package.json`, `apps/api/package.json:21,27-28`, `pnpm-lock.yaml`
- **Evidencia / Reproducción:** `pnpm audit --audit-level=moderate` devuelve **2 Critical, 2 High, 4 Moderate**:
  - `HIGH`: `drizzle-orm <0.45.2` (GHSA-gpj5-g38j-94v9 — SQL injection vía identificadores SQL mal escapados, runtime).
  - `HIGH`: `zod <4.6.6` (agotamiento de memoria al validar colecciones con restricciones muy grandes, runtime).
  - `CRITICAL`: `tinypool <2.1.2` (GHSA-5gmw-xhrv-c9v3 / GHSA-85c8-ppgw-ccpr — Prototype Pollution → RCE, en `vitest`/`wrangler` devDependencies).
- **Impacto:** Riesgo de seguridad/DoS en producción (`drizzle-orm`, `zod`) y en entornos de desarrollo/CI (`tinypool`).
- **Solución recomendada:** Actualizar `drizzle-orm` a `>=0.45.2`, actualizar `vitest`/`wrangler` (o fijar `pnpm.overrides` para `tinypool >=2.1.2`), y limitar tamaño máximo de body HTTP en Hono mientras se planifica la actualización a `zod >=4.6.6` compatible con `@hono/zod-openapi`.

### [AUD-003] Llamada HTTP externa a Resend API sin timeout (`AbortSignal`)
- **Área:** 01 - Descubrimiento y Arquitectura | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/shared/queue/email-consumer.ts:86-93`
- **Evidencia / Reproducción:** `await fetch('https://api.resend.com/emails', { method: 'POST', headers: ..., body: ... })` no define `signal: AbortSignal.timeout(...)`.
- **Impacto:** Si `api.resend.com` responde lento o deja conexiones colgadas, las tareas en `ctx.waitUntil(...)` o en el Cron `scheduled()` pueden agotarse por tiempo límite del Worker antes de registrar el fallo en la cola de reintentos/DLQ.
- **Solución recomendada:** Añadir `signal: AbortSignal.timeout(8_000)` en la llamada `fetch` para fallar rápido y activar el flujo de reintentos + DLQ.

### [AUD-004] "God Component" en Frontend (`LoginPage.tsx` de 1,517 líneas)
- **Área:** 01 - Descubrimiento y Arquitectura | **Severidad:** `P2` | **Estado:** `PARCIAL (Code-Splitting Ola 3)`
- **Ubicación:** `apps/web/src/pages/LoginPage.tsx:1-1517`
- **Evidencia / Reproducción:** Un solo archivo agrupa la Landing Page completa (hero, servicios, showcase interactivo, reseñas, seguimiento público, mapa Huamanga, footer), banners/modales legales, modal de Login y modal de Registro.
- **Impacto:** Alto acoplamiento, dificultad de mantenimiento y bundle inicial único de `605.30 kB` sin code-splitting por ruta/vista.
- **Solución recomendada:** Dividir en `LandingPage.tsx`, `AuthModal.tsx` (`LoginForm` / `RegisterForm`), `PublicTrackingSection.tsx` y `ShowcaseSection.tsx`, aplicando `React.lazy` para los módulos internos tras el login.

### [AUD-005] Ausencia de linter real (`lint` solo re-ejecuta `tsc --noEmit`)
- **Área:** 01 - Descubrimiento y Arquitectura | **Severidad:** `P2` | **Estado:** `ABIERTO`
- **Ubicación:** `apps/api/package.json:10`, `apps/web/package.json:11`
- **Evidencia / Reproducción:** Ambos paquetes definen `"lint": "tsc -p tsconfig.json --noEmit"`, duplicando `typecheck` sin reglas de análisis estático (ESLint/Biome).
- **Impacto:** No se validan automáticamente reglas de React Hooks (`exhaustive-deps`), accesibilidad (`jsx-a11y`) ni patrones inseguros de JavaScript/TypeScript.
- **Solución recomendada:** Configurar Biome o ESLint (`@typescript-eslint`, `react-hooks`, `jsx-a11y`) y conectarlo al script `lint` de Turborepo y CI.

### [AUD-006] Desincronización de variables de entorno en `.env.example`
- **Área:** 01 - Descubrimiento y Arquitectura | **Severidad:** `P3` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `.env.example:27,31` vs `apps/api/src/index.ts:37,60`
- **Evidencia / Reproducción:** `.env.example` incluye `VITE_GOOGLE_MAPS_API_KEY` (no usada; se usa Leaflet) y `K6_LOAD_TEST_KEY`, pero omite `LOAD_TEST_KEY`, que es el nombre real consumido por el Worker en `apps/api/src/index.ts:37`.
- **Impacto:** Posible desconfiguración en nuevos entornos o despliegues manuales.
- **Solución recomendada:** Añadir `LOAD_TEST_KEY` y eliminar `VITE_GOOGLE_MAPS_API_KEY` de `.env.example`.

### [AUD-007] Cinco listados de BD sin paginación ni `LIMIT`
- **Área:** 02 - Base de Datos y Caché | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/modules/orders/infrastructure/drizzle-orders.repo.ts:70-78,120-128`, `apps/api/src/modules/inventory/infrastructure/drizzle-inventory.repo.ts:56-64`, `apps/api/src/modules/roadside/infrastructure/drizzle-roadside.repo.ts:33-58`, `apps/api/src/modules/staff/infrastructure/drizzle-staff.repo.ts:44-52`
- **Evidencia / Reproducción:** `listCustomers`, `listVehicles`, `listParts`, `roadside.list` y `listUsers` ejecutan `SELECT` sin `.limit()` ni paginación (`page`/`pageSize`), devolviendo todas las filas de la tabla en cada solicitud.
- **Impacto:** Al escalar a miles de registros, el Worker puede agotar su límite de RAM (128 MB) o disparar latencia y consumo de transferencia en Neon Free Tier.
- **Solución recomendada:** Implementar paginación (`page`/`pageSize`) o un tope máximo seguro (`limit(100)`) en los 5 listados.

### [AUD-008] Condición de carrera (Read-Modify-Write) en cola de reintentos y lista de bans en Redis
- **Área:** 02 - Base de Datos y Caché | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `apps/api/src/shared/queue/notification-queue.ts:111-126,199-207`, `apps/api/src/modules/security/application/honeypot.service.ts:106-111,148-151`
- **Evidencia / Reproducción:** Se lee un arreglo JSON completo con `cache.get(...)`, se muta en memoria y se reescribe completo con `cache.set(...)` (además pasando por `MultiLevelCache` con L1 local de 8s).
- **Impacto:** Bajo peticiones simultáneas en distintos isolates, dos escrituras concurrentes producen *lost updates* (se pierde un correo fallido de la cola o una IP del índice de bloqueos).
- **Solución recomendada:** Usar comandos atómicos nativos de Redis (`LPUSH`/`RPOP`/`LRANGE` para colas y `SADD`/`SREM`/`SMEMBERS` para el índice de IPs) operando directamente contra L2 (sin L1).

### [AUD-009] Consultas `JOIN`/`ILIKE` frecuentes sin índices adecuados
- **Área:** 02 - Base de Datos y Caché | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `packages/db/src/schema.ts:67-81,215-240` vs `drizzle-roadside.repo.ts:36-39`, `drizzle-orders.repo.ts:63-65,117`, `drizzle-inventory.repo.ts:49`
- **Evidencia / Reproducción:** `roadside_requests.customer_id` y `customers.email` carecen de índice; las búsquedas `ILIKE '%q%'` sobre `customers`, `vehicles.plate` y `parts` hacen *Seq Scan* al iniciar con `%`.
- **Impacto:** Degradación progresiva de consultas de búsqueda y listados por cliente conforme crecen las tablas.
- **Solución recomendada:** Añadir índices B-Tree en `roadside_requests(customer_id, created_at)` y `customers(email)`, y evaluar `pg_trgm` + índices GIN para búsquedas `ILIKE`.

### [AUD-010] Falta de `created_at`/`updated_at`/`deleted_at` en entidades clave y `DELETE` físico en `parts`
- **Área:** 02 - Base de Datos y Caché | **Severidad:** `P2` | **Estado:** `ABIERTO`
- **Ubicación:** `packages/db/src/schema.ts:47-103,139-161,215-240`, `apps/api/src/modules/inventory/infrastructure/drizzle-inventory.repo.ts:130`
- **Evidencia / Reproducción:** `customers` y `vehicles` no tienen `created_at`, `updated_at` ni `deleted_at`; `users` y `roadside_requests` no tienen `updated_at`; `deletePart()` ejecuta `DELETE` físico en BD.
- **Impacto:** Pérdida de trazabilidad de creación/modificación en auditorías administrativas y eliminación irreversible de catálogo.
- **Solución recomendada:** Incorporar timestamps de auditoría y columna `deleted_at` (borrado lógico) en entidades maestras.

### [AUD-011] `SELECT *` en `DrizzleStaffRepository` trae `passwordHash` innecesariamente
- **Área:** 02 - Base de Datos y Caché | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/modules/staff/infrastructure/drizzle-staff.repo.ts:35,47,51`
- **Evidencia / Reproducción:** `findById()` y `listUsers()` consultan todas las columnas de `users` (incluyendo `password_hash`) y luego las descartan en `mapUser()`.
- **Impacto:** Tráfico innecesario de hashes desde Neon y riesgo de exposición si una futura ruta omite `mapUser()`.
- **Solución recomendada:** Seleccionar explícitamente solo columnas públicas (`id`, `email`, `fullName`, `role`, `isActive`, `createdAt`) en `findById` y `listUsers`.

### [AUD-012] Migraciones solo hacia adelante (sin script `down` explícito)
- **Área:** 02 - Base de Datos y Caché | **Severidad:** `P3` | **Estado:** `ABIERTO`
- **Ubicación:** `packages/db/drizzle/0000_initial.sql`
- **Evidencia / Reproducción:** Solo existe migración `up` (`0000_initial.sql`, aunque idempotente con `IF NOT EXISTS`); no hay scripts `down` automatizados para reversión.
- **Impacto:** Rollbacks de esquema en producción requieren SQL manual.
- **Solución recomendada:** Mantener migraciones aditivas (*expand-and-contract*) y acompañar futuras migraciones con su script de reversión documentado.

### [AUD-013] Descuento de stock y aprobación de orden en dos transacciones separadas (riesgo ACID / doble descuento)
- **Área:** 03 - Backend y Resiliencia | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `apps/api/src/modules/orders/application/orders.service.ts:287-305,331-345`
- **Evidencia / Reproducción:** `approveQuote()` ejecuta `inventoryStock.reservePartsForOrder(...)` en una transacción independiente y luego `repo.approveAndMoveToInRepair(...)` en otra transacción. Mismo patrón en `addPartToOrder()`. Dos clics simultáneos en `PENDIENTE_APROBACION` pueden descontar stock dos veces antes de que el estado cambie a `EN_REPARACION`.
- **Impacto:** Pérdida/descuadre de inventario real si falla la segunda transacción o ante concurrencia simultánea sobre la misma orden.
- **Solución recomendada:** Consolidar el descuento de stock, el cambio de estado condicional (`WHERE status = 'PENDIENTE_APROBACION'`) y el registro en `order_parts` en una sola transacción ACID (o compensación automática en `catch`).

### [AUD-014] Conversión de Auxilio Vial a Orden de Trabajo sin transacción única ni bloqueo optimista
- **Área:** 03 - Backend y Resiliencia | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `apps/api/src/modules/roadside/application/roadside.service.ts:107-121`
- **Evidencia / Reproducción:** `updateStatus(..., 'TRASLADADO_A_TALLER')` crea la orden con `createOrderFromRoadside(...)` y luego actualiza `roadside_requests` en una segunda escritura separada. Dos requests concurrentes mientras el estado es `EN_CAMINO` pueden crear dos órdenes de trabajo para un mismo auxilio.
- **Impacto:** Órdenes de trabajo duplicadas o huérfanas en producción.
- **Solución recomendada:** Ejecutar ambas operaciones dentro de una única transacción con actualización condicional (`WHERE id = $1 AND status = 'EN_CAMINO' AND work_order_id IS NULL`).

### [AUD-015] Ausencia de `Idempotency-Key` en endpoints de creación críticos
- **Área:** 03 - Backend y Resiliencia | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `POST /api/v1/orders`, `POST /api/v1/roadside`, `POST /api/v1/orders/:id/approve-quote`
- **Evidencia / Reproducción:** No existe middleware ni validación de cabecera `Idempotency-Key` (ni deduplicación temporal en Redis) ante reintentos de red o doble clic.
- **Impacto:** Creación de órdenes de trabajo o solicitudes de auxilio duplicadas cuando el usuario tiene conexión móvil inestable.
- **Solución recomendada:** Soportar cabecera `Idempotency-Key` en Redis (TTL 5–10 min) para endpoints mutables críticos.

### [AUD-016] `CreateUserRequestSchema` permite contraseñas débiles para cuentas privilegiadas (`ADMIN`/`RECEPCION`/`TECNICO`)
- **Área:** 03 - Backend y Resiliencia | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `packages/contracts/src/staff.ts:55-60`
- **Evidencia / Reproducción:** `CreateUserRequestSchema` valida `password: z.string().min(8)` en vez de `StrongPasswordSchema` (que sí se exige en `RegisterClientRequestSchema:41`).
- **Impacto:** Las cuentas administrativas pueden crearse con contraseñas débiles (ej. `12345678`), debilitando la postura de seguridad frente a cuentas cliente.
- **Solución recomendada:** Reemplazar `z.string().min(8)` por `StrongPasswordSchema` en `CreateUserRequestSchema`.

### [AUD-017] Rol `CLIENTE` puede enviar `parts` en `approveQuote` y descontar stock vía API directa
- **Área:** 03 - Backend y Resiliencia | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/modules/orders/application/orders.service.ts:266-290`
- **Evidencia / Reproducción:** Aunque el frontend oculta la selección de repuestos para `CLIENTE` (`OrdersKanbanPage.tsx:451`), `OrdersService.approveQuote()` no restringe `input.parts` por rol en servidor. Un cliente autenticado con una orden en `PENDIENTE_APROBACION` puede invocar `POST /api/v1/orders/:id/approve-quote` enviando `parts` arbitrarios y descontar stock real del inventario.
- **Impacto:** Alteración no autorizada del inventario del taller desde una cuenta de cliente (falla de validación de regla de negocio en servidor).
- **Solución recomendada:** Rechazar con `403 Forbidden` (o ignorar explícitamente) cualquier `input.parts.length > 0` cuando `actor.role === 'CLIENTE'`.

### [AUD-018] Botones de transición Kanban sin estado `disabled` durante mutaciones activas
- **Área:** 04 - Frontend, UI/UX y Accesibilidad | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/web/src/pages/OrdersKanbanPage.tsx:385-530`
- **Evidencia / Reproducción:** Los botones *Asignar*, *Pasar a Diagnóstico*, *Enviar Cotización*, *Aprobar e Iniciar Reparación*, *Rechazar*, *Marcar LISTO PARA ENTREGA* y *Confirmar ENTREGA* no reciben `disabled={...Mutation.isPending}` ni muestran estado de carga.
- **Impacto:** Un doble clic rápido dispara peticiones simultáneas de cambio de estado o descuento de repuestos (amplificando `AUD-013`).
- **Solución recomendada:** Pasar `disabled={mutation.isPending}` y texto de carga (`Procesando...`) a todos los botones de acción del modal de detalle.

### [AUD-019] Ausencia de estados de carga (*Skeletons*) y error con botón "Reintentar" en las 4 vistas principales
- **Área:** 04 - Frontend, UI/UX y Accesibilidad | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `apps/web/src/pages/OrdersKanbanPage.tsx`, `InventoryPage.tsx`, `RoadsidePage.tsx`, `DashboardKpisPage.tsx`
- **Evidencia / Reproducción:** Ninguna de las 4 páginas renderiza estado para `query.isLoading` ni `query.isError`; al fallar la API (`500`/offline) o mientras carga, muestran falsos estados vacíos ("Sin órdenes").
- **Impacto:** Confusión del operador en campo (cree que se borraron sus órdenes cuando solo perdió señal) sin opción de reintento manual.
- **Solución recomendada:** Agregar skeletons acordes al layout para `isLoading` y banner de error con botón `Reintentar` (`query.refetch()`) para `isError`.

### [AUD-020] Imágenes JPEG de Landing sin optimizar a WebP/AVIF (3.12 MB totales)
- **Área:** 04 - Frontend, UI/UX y Accesibilidad | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `apps/web/public/images/{build-engine,build-sedan,build-ecu,build-brakes,hero-car}.jpg`, `apps/web/src/pages/LoginPage.tsx:826`
- **Evidencia / Reproducción:** Las 5 fotos principales pesan entre `493 KB` y `721 KB` en formato JPEG (`3.12 MB` en conjunto), y las miniaturas de reseñas (`LoginPage.tsx:826`) carecen de `loading="lazy"`.
- **Impacto:** Degrada el LCP (Largest Contentful Paint) y consume datos innecesarios en redes móviles 3G/4G.
- **Solución recomendada:** Convertir las fotos a WebP/AVIF comprimido (<120 KB cada una) y añadir `loading="lazy"` + dimensiones explícitas en imágenes debajo del pliegue.

### [AUD-021] Barreras de accesibilidad por teclado en tarjetas Kanban y área táctil reducida en Logout móvil
- **Área:** 04 - Frontend, UI/UX y Accesibilidad | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `apps/web/src/pages/OrdersKanbanPage.tsx:224-228`, `apps/web/src/App.tsx:161-163`
- **Evidencia / Reproducción:** Las tarjetas del tablero (`<Card onClick={...}>`) son `<div>` sin `role="button"`, `tabIndex={0}` ni `onKeyDown`. En el header móvil, el botón de cerrar sesión (`App.tsx:161`) no tiene `type="button"`, `aria-label` y mide solo `16×16 px` (< `44×44 px` recomendado WCAG/Apple HIG).
- **Impacto:** Imposibilidad de operar el Kanban solo con teclado y dificultad táctil/lector de pantalla en dispositivos móviles.
- **Solución recomendada:** Convertir las tarjetas Kanban en botones semánticos (o añadir `role="button"`, `tabIndex={0}` y soporte `Enter`/`Space`) y ampliar el botón Logout móvil a `h-11 w-11` con `aria-label="Cerrar sesión"`.

### [AUD-022] Ausencia de etiquetas OpenGraph / Twitter Card en `index.html`
- **Área:** 04 - Frontend, UI/UX y Accesibilidad | **Severidad:** `P3` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `apps/web/index.html:1-21`
- **Evidencia / Reproducción:** No existen etiquetas `og:title`, `og:description`, `og:image` ni `link rel="canonical"`.
- **Impacto:** Al compartir `https://carfixpro.dev` por WhatsApp o redes sociales no se muestra tarjeta visual previa del taller.
- **Solución recomendada:** Añadir metadatos OpenGraph básicos apuntando a una imagen promocional optimizada de CarFix Pro.

### [AUD-023] Ausencia de cabeceras de seguridad HTTP (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`) en el Frontend en producción
- **Área:** 05 - Ciberseguridad (AppSec) | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/web/public/_headers` (ausente) y `apps/api/src/shared/middleware/request-context.ts` (falta `HSTS`) — verificado vía `HEAD https://carfixpro.dev` y `GET https://api.carfixpro.dev/health`
- **Evidencia / Reproducción:** `https://carfixpro.dev` no devuelve `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options` ni `Referrer-Policy`. La API sí envía `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` y `Referrer-Policy: no-referrer`, pero omite `Strict-Transport-Security`.
- **Impacto:** Exposición a *Clickjacking* (incrustación en iframes), *MIME sniffing* y falta de mitigación en profundidad frente a XSS.
- **Solución recomendada:** Crear `apps/web/public/_headers` con `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=31536000; includeSubDomains` y `Content-Security-Policy` ajustada a `api.carfixpro.dev`, Google Fonts y tiles OpenStreetMap; añadir `HSTS` en la API.

### [AUD-024] JWT de 8 horas almacenado en `localStorage` sin revocación al desactivar usuario o cerrar sesión
- **Área:** 05 - Ciberseguridad (AppSec) | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `apps/web/src/lib/api-client.ts:52`, `apps/api/src/shared/middleware/auth.ts:17-29`
- **Evidencia / Reproducción:** El token Bearer (`expiresIn: 28800` = 8 horas) se guarda en `localStorage` y `createAuthMiddleware` valida únicamente firma/expiración sin consultar lista de revocación ni estado `isActive`. Si un ADMIN desactiva a un empleado (`PATCH /staff/users/:id { isActive: false }`), el token previo sigue siendo válido hasta 8 horas.
- **Impacto:** Ventana de acceso post-desactivación de hasta 8 horas y mayor exposición del token frente a eventuales XSS en dependencias de terceros.
- **Solución recomendada:** Migrar a cookies `HttpOnly; Secure; SameSite=Lax` (o tokens cortos de 15 min + refresh `HttpOnly`) y registrar `userId` revocados en Upstash Redis al desactivar cuentas o cerrar sesión.

### [AUD-025] Ausencia de logs estructurados de auditoría en acciones críticas de Staff e Inventario
- **Área:** 05 - Ciberseguridad (AppSec) | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `apps/api/src/modules/staff/application/staff.service.ts`, `apps/api/src/modules/inventory/application/inventory.service.ts`
- **Evidencia / Reproducción:** Mientras el módulo de Honeypot sí emite `logJson(...)`, ni `staff.service.ts` ni `inventory.service.ts` registran eventos de auditoría dedicados para logins fallidos (no canario), creación de usuarios, cambios de rol/desactivación o eliminación de repuestos.
- **Impacto:** Menor trazabilidad forense ante intentos de fuerza bruta distribuidos o cambios administrativos indebidos.
- **Solución recomendada:** Emitir `logJson('info'|'warn', ...)` (con `actorId`, `targetId`, `action`, sin contraseñas ni tokens) en `login` fallido, `createUser`, `updateUser` y `deletePart`.

### [AUD-026] `/docs` (Swagger UI) y `/openapi.json` accesibles públicamente en producción
- **Área:** 05 - Ciberseguridad (AppSec) | **Severidad:** `P3` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/app.ts:124-132`
- **Evidencia / Reproducción:** `https://api.carfixpro.dev/docs` y `/openapi.json` se sirven sin restricción en producción.
- **Impacto:** Facilita el mapeo automático de todos los endpoints y esquemas internos por atacantes externos (útil para sustentación académica, recomendable restringir en operación comercial).
- **Solución recomendada:** Condicionar su exposición mediante variable `ENABLE_API_DOCS` en entornos comerciales.

### [AUD-027] Sesión expirada (`HTTP 401`) no limpia el token ni redirige a re-autenticación en Frontend
- **Área:** 06 - QA Extremo y Carga | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/web/src/lib/api-client.ts:67-91`
- **Evidencia / Reproducción:** Si el JWT expira tras 8 horas mientras el usuario llena un formulario y pulsa Guardar, `request()` solo lanza `ApiProblemError(401)` sin limpiar `sgit_access_token` ni notificar a `AuthContext`.
- **Impacto:** El usuario queda atrapado recibiendo errores 401 en cada clic sin explicación clara de que su sesión caducó.
- **Solución recomendada:** Interceptar `401` (fuera de `/auth/login`) para emitir un evento `auth:expired` que limpie la sesión y solicite re-autenticación.

### [AUD-028] Falta de límites máximos en `quoteTotal` y array `parts` ante datos extremos
- **Área:** 06 - QA Extremo y Carga | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `packages/contracts/src/orders.ts:61,72`
- **Evidencia / Reproducción:** `quoteTotal: z.number().min(0)` carece de `.finite().max(999_999.99)` (un número extremo provoca overflow `500` en `numeric(12,2)` de PostgreSQL); `parts: z.array(OrderPartAllocationSchema)` carece de `.max(50)`, permitiendo payloads de miles de ítems en una sola transacción.
- **Impacto:** Error `500` reproducible con montos extremos y vector de saturación de memoria/BD en `POST /orders/:id/approve`.
- **Solución recomendada:** Añadir `.finite().max(999_999.99)` en `quoteTotal` y `.max(50)` en `parts`.

### [AUD-029] Cobertura 0% de pruebas unitarias en Frontend (`apps/web`)
- **Área:** 06 - QA Extremo y Carga | **Severidad:** `P2` | **Estado:** `ABIERTO`
- **Ubicación:** `apps/web/package.json`, `apps/web/src/lib/form-validation.ts`
- **Evidencia / Reproducción:** `pnpm test` pasa 35/35 pruebas en `apps/api`, pero `apps/web` no posee script `test` ni pruebas unitarias para reglas defensivas de DNI/celular/contraseña ni componentes clave.
- **Impacto:** Regresiones silenciosas en validaciones UI o flujos del cliente no son detectadas en CI.
- **Solución recomendada:** Configurar Vitest en `apps/web` con pruebas unitarias de `form-validation.ts` y vistas principales.

### [AUD-030] Script de carga `k6` solo cubre endpoints públicos livianos (`/health` y `/orders/track`)
- **Área:** 06 - QA Extremo y Carga | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 3)`
- **Ubicación:** `tests/load/k6-carfixpro.js:33-46`
- **Evidencia / Reproducción:** El script k6 del repositorio no incluye los 4 endpoints más exigentes: `POST /auth/login` (PBKDF2 100k), `GET /reports/kpis`, `GET /orders` y `POST /orders/:id/approve`.
- **Impacto:** Las métricas `p95` de k6 no reflejan el verdadero cuello de botella bajo picos de usuarios autenticados.
- **Solución recomendada:** Ampliar `k6-carfixpro.js` con escenarios autenticados ponderados y umbrales `p95` diferenciados.

#### Matriz E2E Obligatoria Pre-Despliegue (`360px` Móvil y `1280px+` Escritorio)
1. **Landing + Legal (`360px` / `1280px`):** Mapa Huamanga visible, banner de cookies, apertura/cierre de modales legales sin desbordamiento horizontal.
2. **Registro Defensivo + Login (`360px` / `1280px`):** DNI exacto 8 dígitos, celular 9 dígitos (inicia en 9), contraseña fuerte + confirmación sin scroll forzado y sin falso positivo de autofill en Honeypot.
3. **Ciclo Kanban 6 Fases + Correo (`1280px`):** `RECEPCION → DIAGNOSTICO → PENDIENTE_APROBACION → EN_REPARACION (con repuesto) → LISTO_PARA_ENTREGA → ENTREGADO`, scroll independiente por columna.
4. **Auxilio 24/7 GPS + PWA (`360px`):** Solicitud desde `CLIENTE`, asignación y conversión a orden de trabajo.
5. **RBAC + Radar Honeypot (`1280px`):** Verificación de 403 para `CLIENTE` en `/security/honeypot/summary` y desbloqueo de IP desde `ADMIN`.

### [AUD-031] `cd.yml` despliega a producción en `push: main` sin ejecutar `pnpm test` ni esperar a `ci.yml`
- **Área:** 07 - DevOps y Observabilidad | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `.github/workflows/cd.yml:3-13,31-69`
- **Evidencia / Reproducción:** `cd.yml` corre en paralelo con `ci.yml` en cada push a `main` y despliega tras `pnpm build` sin correr `pnpm typecheck` ni `pnpm test`.
- **Impacto:** Un commit con pruebas rotas puede desplegarse automáticamente a producción antes de que CI avise el fallo.
- **Solución recomendada:** Ejecutar `pnpm typecheck && pnpm test` en `cd.yml` antes de migrar/desplegar, o encadenar CD mediante `workflow_run` tras el éxito de CI.

### [AUD-032] `/health` no verifica conectividad real a Neon PostgreSQL ni Upstash Redis
- **Área:** 07 - DevOps y Observabilidad | **Severidad:** `P1` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/api/src/app.ts:119-121`
- **Evidencia / Reproducción:** `GET /health` retorna siempre `200 OK` estático sin consultar la BD ni Redis.
- **Impacto:** El smoke test post-deploy y monitores externos reportan servicio saludable incluso con base de datos caída.
- **Solución recomendada:** Añadir `/health/ready` que ejecute `SELECT 1` en PostgreSQL y verifique Redis, retornando `503` ante fallo.

### [AUD-033] Ausencia de entorno `staging` separado en `wrangler.toml` y `cd.yml`
- **Área:** 07 - DevOps y Observabilidad | **Severidad:** `P2` | **Estado:** `ABIERTO`
- **Ubicación:** `apps/api/wrangler.toml`, `apps/web/wrangler.toml`, `.github/workflows/cd.yml:12`
- **Evidencia / Reproducción:** Solo existe el entorno `production`; no hay `[env.staging]` ni branch de Neon separado para validar cambios previos.
- **Impacto:** Las migraciones y pruebas de despliegue se validan directamente contra producción.
- **Solución recomendada:** Configurar `[env.staging]` en `wrangler.toml` con un branch gratuito de Neon PostgreSQL.

### [AUD-034] Sin `ErrorBoundary` global en Frontend ni `[observability]` persistente en `wrangler.toml`
- **Área:** 07 - DevOps y Observabilidad | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 1)`
- **Ubicación:** `apps/web/src/main.tsx`, `apps/api/wrangler.toml`
- **Evidencia / Reproducción:** Falta `[observability] enabled = true` en `apps/api/wrangler.toml` y no hay `ErrorBoundary` en React para capturar errores de renderizado.
- **Impacto:** Un error inesperado en UI deja la pantalla en blanco al usuario; los logs de Workers no quedan retenidos en Cloudflare Observability.
- **Solución recomendada:** Habilitar `[observability]` en `wrangler.toml` (incluido en Plan Free) y envolver `<App />` en un `ErrorBoundary` con botón de recarga.

### [AUD-035] Ausencia de runbook y procedimiento probado de Rollback (< 2 min)
- **Área:** 07 - DevOps y Observabilidad | **Severidad:** `P2` | **Estado:** `CERRADO (Ola 2)`
- **Ubicación:** `docs/` y `.github/workflows/cd.yml`
- **Evidencia / Reproducción:** No existe documentación operativa ni workflow de reversión rápida (`npx wrangler rollback`).
- **Impacto:** Mayor MTTR (tiempo medio de recuperación) ante un despliegue fallido.
- **Solución recomendada:** Crear `docs/RUNBOOK_ROLLBACK.md` con el procedimiento de `wrangler rollback` (<30s) y verificación post-rollback.

---

## Plan de Remediación Priorizado

### Fase A — Bloqueantes (`P0`): 0 hallazgos
- No se detectaron vulnerabilidades críticas `P0` activas (IDOR, XSS, SQLi, secretos filtrados o pérdida de datos directa).

### Fase B — Prioridad Alta (`P1`): 15 hallazgos (4 lotes recomendados)
1. **Lote 1 — Seguridad y Arranque:** `AUD-001` (fail-fast `JWT_SECRET`), `AUD-023` (cabeceras CSP/HSTS/X-Frame en `apps/web/public/_headers` + HSTS API), `AUD-002` (actualizar `drizzle-orm` y `tinypool`), `AUD-024` (revocación de sesiones/usuarios desactivados en Redis).
2. **Lote 2 — Integridad ACID y Concurrencia:** `AUD-013` (transacción única en `approveQuote`/`addPartToOrder`), `AUD-014` (transacción + bloqueo optimista en `roadside → work_order`), `AUD-015` (`Idempotency-Key` en POST críticos), `AUD-008` (comandos atómicos Redis para cola y bans).
3. **Lote 3 — Resiliencia, Límites y QA:** `AUD-003` (timeout `AbortSignal.timeout(8000)` en Resend), `AUD-007` (`LIMIT`/paginación en los 5 listados), `AUD-028` (`.finite().max(...)` en `quoteTotal` y `.max(50)` en `parts`), `AUD-018` (`disabled={isPending}` en botones Kanban), `AUD-027` (manejo automático de `401` expirado en `api-client.ts`).
4. **Lote 4 — CI/CD y Salud:** `AUD-031` (ejecutar `typecheck` + `test` dentro de `cd.yml` antes del deploy), `AUD-032` (endpoint `/health/ready` validando Neon + Redis).

### Fase C — Prioridad Media (`P2`): 16 hallazgos
- **Backend/BD:** `AUD-017` (bloquear `parts` para `CLIENTE` en servidor), `AUD-016` (`StrongPasswordSchema` en `CreateUser`), `AUD-009` (índices `roadside_requests.customer_id` y `customers.email`), `AUD-011` (no traer `passwordHash` en `listUsers`/`findById`), `AUD-025` (logs de auditoría en Staff/Inventario), `AUD-010` (timestamps/soft delete).
- **Frontend/UX:** `AUD-019` (skeletons + botón Reintentar en las 4 vistas), `AUD-021` (accesibilidad teclado en tarjetas Kanban + área táctil Logout móvil), `AUD-020` (comprimir imágenes a WebP), `AUD-004` (dividir `LoginPage.tsx` + lazy loading), `AUD-034` (`ErrorBoundary` + `[observability]`).
- **Calidad/DevOps:** `AUD-005` (linter Biome/ESLint), `AUD-029` (tests unitarios Frontend), `AUD-030` (escenarios autenticados en k6), `AUD-033` (`[env.staging]`), `AUD-035` (`RUNBOOK_ROLLBACK.md`).

### Fase D — Prioridad Baja (`P3`): 4 hallazgos
- `AUD-006` (`.env.example`), `AUD-012` (guía rollback migraciones), `AUD-022` (OpenGraph en `index.html`), `AUD-026` (flag `ENABLE_API_DOCS`).

---

## Verificaciones Manuales Pendientes (Fuera del Repositorio)
- [ ] **Área 01:** Confirmar en Cloudflare Workers → Settings → Variables & Secrets que `JWT_SECRET` en producción sea un valor aleatorio fuerte (≥32 bytes) distinto del literal de desarrollo.
- [ ] **Área 02:** Verificar en Neon Console que el pooler (`-pooler`) y backups automáticos / Point-in-Time Recovery estén habilitados según el plan.
- [ ] **Área 05:** Verificar en Cloudflare Dashboard → SSL/TLS → Edge Certificates que "Always Use HTTPS" y HSTS estén activados a nivel de zona `carfixpro.dev`.
- [ ] **Área 07 (Alertas/Uptime):** Configurar monitor externo gratuito (UptimeRobot / BetterStack) sobre `https://carfixpro.dev` y `https://api.carfixpro.dev/health`.
- [ ] **Área 07 (Backups/DRP):** Confirmar en Neon Console la retención de backups / Point-in-Time Recovery y probar una restauración en un branch de prueba.
- [ ] **Área 07 (WAF/DDoS):** Verificar en Cloudflare Dashboard → Security que Bot Fight Mode y protección DDoS estén activos en `carfixpro.dev`.
