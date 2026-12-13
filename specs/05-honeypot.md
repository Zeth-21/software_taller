# Especificación SDD — Módulo 05: Defensa Activa "Tarros de Miel" (Honeypots)

## 1. Propósito y Alcance
Implementar una estrategia de defensa activa en 3 capas (Honeypots) integrada con **Cloudflare Workers** y **Upstash Redis** para detectar, registrar y bloquear automáticamente bots, escáneres de vulnerabilidades y atacantes de credenciales, con observabilidad exclusiva para el rol `ADMIN` (**Roberto Atao - PIGI**) en el módulo **KPIs & Staff**.

---

## 2. Arquitectura de 3 Capas

### Capa 1: Campos Trampa Invisibles Anti-Bot (Formularios Públicos)
- **Formularios cubiertos:**
  - `POST /api/v1/auth/login` (Inicio de sesión)
  - `POST /api/v1/auth/register` (Registro de cliente)
  - `POST /api/v1/roadside` (Solicitud de Auxilio Mecánico Vial 24/7)
- **Mecanismo:**
  - Campo opcional `website` en el contrato Zod y en el DOM (oculto visualmente fuera de pantalla con `aria-hidden="true"`, `tabIndex={-1}`, `autoComplete="off"`, sin usar `type="hidden"` ni `display: none` para atrapar bots automatizados).
  - Si `website` llega con contenido no vacío, se dispara `LAYER_1_FORM_TRAP` (severidad `MEDIUM`), se registra el evento estructurado, se aplica auto-ban temporal en Redis (salvo exención `X-Load-Test-Key`) y se rechaza la solicitud con `403 Forbidden` (RFC 7807 `/errors/honeypot-triggered`).

### Capa 2: Rutas Señuelo en la API + Auto-Ban en Upstash Redis
- **Rutas señuelo (todos los métodos HTTP):**
  - `/.env`
  - `/.git/config`
  - `/wp-admin` (y `/wp-admin/*`)
  - `/wp-login.php`
  - `/phpmyadmin` (y `/phpmyadmin/*`)
  - `/api/v1/admin/export-db`
  - `/api/v1/debug/secrets`
- **Comportamiento:**
  - Extrae la IP real del cliente (`CF-Connecting-IP` → `X-Forwarded-For` → `X-Real-IP`).
  - Emite log JSON estructurado `honeypot_triggered` (`layer: 'LAYER_2_DECOY_ROUTE'`, `severity: 'HIGH'`).
  - Registra el evento en el historial acotado de Redis (`honeypot:events`, máx. 100 eventos) y bloquea temporalmente la IP (`honeypot:ban:{ip}`, TTL por defecto `3600s` = 1 hora).
  - **Exención para pruebas de carga (k6):** si la solicitud incluye la cabecera `X-Load-Test-Key` válida (coincidiendo con `LOAD_TEST_KEY` si está configurada en producción), se registra el evento con `exempt: true, banned: false` y **no** se banea la IP.
  - **Guardia global (`honeypotGuardMiddleware`):** toda solicitud posterior desde una IP baneada (excepto `/health` y requests con `X-Load-Test-Key` válido) recibe `403 Forbidden` (`type: '/errors/ip-banned'`).

### Capa 3: Credenciales Canario + Panel "Radar Honeypot" (ADMIN Only)
- **Credenciales canario armadas en `POST /api/v1/auth/login`:**
  - `root@carfixpro.pe`
  - `superadmin@carfixpro.pe`
  - `backup@carfixpro.pe`
  - `sysadmin@autoservicio.pe`
  - `dbadmin@carfixpro.pe`
- **Comportamiento:**
  - Al detectar un intento de login con cualquiera de estos correos, se dispara `LAYER_3_CANARY_CREDENTIAL` (severidad `CRITICAL`), se emite log `honeypot_canary_triggered`, se aplica auto-ban extendido (`86400s` = 24 horas, salvo `X-Load-Test-Key`) y se devuelve la respuesta estándar `401 Invalid Credentials` para no delatar la trampa.
- **Endpoints administrativos (RBAC `ADMIN` únicamente):**
  - `GET /api/v1/security/honeypot/summary`: devuelve estadísticas por capa, lista de IPs activamente bloqueadas, últimos eventos y trampas armadas.
  - `DELETE /api/v1/security/honeypot/bans/{ip}`: desbloquea manualmente una IP desde el panel **Radar Honeypot**.

---

## 3. Claves en Upstash Redis
| Clave | Tipo / Valor | TTL | Propósito |
| :--- | :--- | :--- | :--- |
| `honeypot:ban:{ip}` | `HoneypotBan` JSON | `3600s` (Capa 1/2) / `86400s` (Capa 3) | Estado de bloqueo activo por IP |
| `honeypot:bans:index` | `string[]` (IPs activas) | `86400s` | Índice rápido para listar bloqueos sin `SCAN` |
| `honeypot:events` | `HoneypotEvent[]` (máx. 100) | `604800s` (7 días) | Telemetría reciente para el panel Radar Honeypot |

---

## 4. Criterios de Aceptación
- [x] Los formularios públicos (Login, Registro, Auxilio 24/7) incluyen campo trampa invisible `website` y la API bloquea envíos con valor no vacío.
- [x] Las 7 rutas señuelo registran eventos estructurados y aplican auto-ban temporal en Redis, respetando la exención `X-Load-Test-Key`.
- [x] Las credenciales canario disparan alerta `CRITICAL`, aplican ban de 24h y responden `401` estándar.
- [x] `GET /api/v1/security/honeypot/summary` y `DELETE /api/v1/security/honeypot/bans/{ip}` rechazan cualquier rol distinto de `ADMIN` con `403 Forbidden`.
- [x] El panel **Radar Honeypot** en KPIs & Staff es visible exclusivamente para `ADMIN` y permite desbloquear IPs en un clic.
