# Guía de Despliegue, DNS y Seguridad en Cloudflare Edge

Esta guía detalla la configuración de producción para **SGIT "AutoServicio Total"** en el ecosistema **Cloudflare Edge** (`Pages`, `Workers`, `Hyperdrive`, `R2`, `Queues`, `DNS`, `WAF`).

---

## 1. Mapa de Subdominios y DNS (Cloudflare Proxy Activo)

| Subdominio | Tipo | Destino | Proxy (Nube Naranja) | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `app.tudominio.com` | `CNAME` | `<proyecto>.pages.dev` | Activado | Frontend Web/PWA (React + Vite) |
| `api.tudominio.com` | `Worker Route` | `sgit-api-prod` | Activado | Backend REST API (Hono en Workers) |
| `assets.tudominio.com` | `R2 Custom Domain` | Bucket `sgit-assets-prod` | Activado | Imágenes de vehículos y diagnósticos (lectura controlada/firmada) |

---

## 2. Servicios Cloudflare Requeridos

### 2.1 Cloudflare Hyperdrive (Connection Pooling PostgreSQL)
```bash
wrangler hyperdrive create sgit-pg-primary \
  --connection-string="postgres://<user>:<pass>@<neon-primary-host>/<db>?sslmode=require"
```
- Vincular en `apps/api/wrangler.toml` bajo `[[hyperdrive]]` con `binding = "HYPERDRIVE"`.
- Para la réplica de lectura de KPIs, usar `DATABASE_READ_REPLICA_URL` (Neon Read Replica con PgBouncer) o una segunda instancia de Hyperdrive (`HYPERDRIVE_READ`).

### 2.2 Cloudflare R2 (Almacenamiento de Fotos)
```bash
wrangler r2 bucket create sgit-assets-prod
```
- Configurar CORS en el bucket para permitir `PUT` y `GET` desde `https://app.tudominio.com`.
- La API firma URLs temporales (TTL 5 minutos) usando credenciales S3 de R2 (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID`).

### 2.3 Cloudflare Queues (Notificaciones y Alertas)
```bash
wrangler queues create sgit-notifications-queue
wrangler queues create sgit-notifications-dlq
```
- **Productor:** Worker `sgit-api` (`binding = "NOTIFICATIONS_QUEUE"`).
- **Consumidor:** Worker `sgit-api` (handler `queue()`) con `max_batch_size = 10`, `max_retries = 3`, `dead_letter_queue = "sgit-notifications-dlq"`.

---

## 3. Seguridad WAF y Regla de Bypass para Pruebas k6 (5k–10k VUs)

Para proteger la API en producción contra abuso y DDoS sin bloquear nuestras pruebas de carga controladas con **Grafana k6**:

1. **SSL/TLS:** Modo **Full (Strict)** + HSTS habilitado + TLS mínimo 1.2.
2. **Rate Limiting WAF (Producción):**
   - `/api/v1/auth/login`: máx. 20 req/min por IP.
   - `/api/v1/*`: máx. 300 req/min por IP.
3. **Regla WAF Custom de Bypass para k6:**
   - Expresión:
     `(http.host eq "api.tudominio.com") and (http.request.headers["x-load-test-key"][0] eq "<SECRET_LOAD_TEST_KEY>")`
   - Acción: **Skip** → Rate Limiting y Bot Fight Mode.
   - **Nota de seguridad:** Rotar `SECRET_LOAD_TEST_KEY` tras cada ventana de pruebas de estrés y deshabilitar la regla fuera de ventanas de testing.

---

## 4. Variables de Entorno y Secrets (`wrangler secret put`)

| Variable | Tipo | Descripción |
| :--- | :--- | :--- |
| `DATABASE_URL` | Secret | Cadena de conexión Neon PostgreSQL Primary (fallback local / migraciones) |
| `DATABASE_READ_REPLICA_URL` | Secret | Cadena de conexión Neon Read Replica para KPIs |
| `UPSTASH_REDIS_REST_URL` | Secret | Endpoint HTTP REST de Upstash Redis |
| `UPSTASH_REDIS_REST_TOKEN` | Secret | Token de autenticación de Upstash Redis |
| `JWT_SECRET` | Secret | Clave secreta HMAC-SHA256 (>= 32 bytes aleatorios) |
| `RESEND_API_KEY` | Secret | API key de Resend para envío de correos |
| `EMAIL_FROM` | Var | Remitente verificado (ej. `no-reply@tudominio.com`) |
| `ADMIN_ALERT_EMAIL` | Var | Correo destino para alertas de stock mínimo |
| `R2_ACCOUNT_ID` | Secret | ID de cuenta Cloudflare para firma S3 de R2 |
| `R2_ACCESS_KEY_ID` | Secret | Access Key R2 para URLs firmadas |
| `R2_SECRET_ACCESS_KEY` | Secret | Secret Key R2 para URLs firmadas |
| `R2_PUBLIC_BASE_URL` | Var | `https://assets.tudominio.com` |
| `CORS_ORIGIN` | Var | `https://app.tudominio.com` |
