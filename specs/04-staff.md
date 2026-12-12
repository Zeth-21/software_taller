# Especificación SDD — Módulo 04: Personal, Seguridad RBAC y Reportes KPI (`staff`)

## 1. Propósito y Alcance
Proveer autenticación JWT stateless, autorización estricta basada en roles (RBAC), administración de personal del taller y un dashboard operativo con métricas clave de rendimiento (KPIs) optimizado para alta concurrencia.

---

## 2. Autenticación y Seguridad (OWASP Top 10)

1. **Hash de contraseñas compatible con Cloudflare Workers:**
   - PBKDF2-HMAC-SHA256 vía Web Crypto API (`crypto.subtle`) con salt aleatorio de 16 bytes y 100,000 iteraciones (formato almacenado `pbkdf2_sha256$100000$<salt_hex>$<hash_hex>`), comparación en tiempo constante.
2. **JWT Stateless:**
   - Firmado con HMAC-SHA256 (`HS256`) vía Web Crypto API (`jose` o `hono/jwt`).
   - Payload mínimo: `{ sub: userId, email, role, fullName, iat, exp }`.
   - Expiración por defecto: `8h` (access token).
   - Validación obligatoria de `is_active` al emitir token y rechazo de tokens inválidos/expirados con `401 Unauthorized` (RFC 7807).
3. **Hardening HTTP:**
   - Cabeceras de seguridad (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).
   - Validación estricta de esquemas con Zod en todos los inputs (prevención de inyección y mass assignment).
   - CORS restringido a `CORS_ORIGIN`.

---

## 3. Matriz RBAC por Módulo y Endpoint

| Recurso / Acción | `ADMIN` | `RECEPCION` | `TECNICO` | `CLIENTE` |
| :--- | :---: | :---: | :---: | :---: |
| `POST /auth/login` | Público | Público | Público | Público |
| `GET /auth/me` | Sí | Sí | Sí | Sí |
| `GET/POST/PATCH /staff/users` | Sí | Solo lectura técnicos | No | No |
| `GET /reports/kpis` | Sí | Sí | No | No |
| `POST/GET /customers`, `/vehicles` | Sí | Sí | Lectura | Solo propios |
| `GET /orders` (Kanban) | Todas | Todas | Asignadas/Todas | Solo propias |
| `POST /orders` | Sí | Sí | No | No |
| `PATCH /orders/:id/assign` | Sí | Sí | No | No |
| `POST /orders/:id/diagnosis` | Sí | Sí | Sí (asignada) | No |
| `POST /orders/:id/approve` | Sí | Sí | No | Sí (propia) |
| `POST /orders/:id/parts` | Sí | No | Sí (asignada) | No |
| `PATCH /orders/:id/status` | Sí | Sí (según matriz) | Sí (según matriz) | Solo rechazar |
| `GET /inventory/parts` | Sí | Sí | Sí | No |
| `POST/PATCH/DELETE /inventory/parts` | Sí | No | No | No |
| `POST /inventory/parts/:id/movements` | Sí | Solo `IN` | No | No |
| `POST /roadside` | Sí | Sí | No | Sí (propios) |
| `POST /roadside/:id/assign` | Sí | Sí | No | No |
| `PATCH /roadside/:id/status` | Sí | Sí (según matriz) | Sí (asignada) | No |

---

## 4. Dashboard Operativo de KPIs (`GET /api/v1/reports/kpis`)

Parámetros de consulta: `from` (ISO date, default últimos 30 días), `to` (ISO date, default hoy).

### Métricas devueltas:
1. **Resumen de Órdenes por Estado:** conteo agrupado por `work_order_status` en el período.
2. **Órdenes Atendidas / Entregadas:** total creadas, total entregadas, total canceladas, ingresos aprobados acumulados (`SUM(quote_total)`).
3. **Tiempo Promedio de Reparación (en horas):** `AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600)` para órdenes en estado `ENTREGADO`.
4. **Consumo de Repuestos (Top 10):** repuestos más consumidos (`SUM(quantity)` de `inventory_movements` con `type = 'OUT'`) + conteo actual de repuestos en alerta de stock mínimo (`stock_current <= stock_min`).
5. **Productividad por Técnico:** por cada técnico (`id`, `full_name`), número de órdenes entregadas en el período, órdenes activas actuales y tiempo promedio de atención en horas.

### Optimización de Rendimiento
- Se ejecuta contra la **Read Replica** de PostgreSQL (`DATABASE_READ_REPLICA_URL`, con fallback a Primary en local).
- Cacheado en **Upstash Redis** bajo clave `reports:kpis:{from}:{to}` con **TTL = 60 segundos**.

---

## 5. Casos Borde y Errores (RFC 7807)

| Caso Borde | HTTP Status | `type` (RFC 7807) |
| :--- | :--- | :--- |
| Credenciales incorrectas o usuario inactivo | `401 Unauthorized` | `/errors/invalid-credentials` |
| Token expirado o malformado | `401 Unauthorized` | `/errors/unauthorized` |
| Rol sin permiso para el endpoint | `403 Forbidden` | `/errors/forbidden` |
| Email duplicado al crear usuario | `409 Conflict` | `/errors/duplicate-email` |
| Rango de fechas inválido (`from > to`) | `400 Bad Request` | `/errors/validation-error` |

---

## 6. Criterios de Aceptación
- [ ] Todas las contraseñas se almacenan hasheadas con PBKDF2-SHA256 + salt único; jamás se retorna `password_hash` en ninguna respuesta.
- [ ] Todo endpoint protegido valida JWT y rol antes de invocar cualquier caso de uso.
- [ ] `GET /api/v1/reports/kpis` responde en `< 150 ms` desde caché Redis bajo carga concurrente y calcula métricas exactas contra PostgreSQL.
