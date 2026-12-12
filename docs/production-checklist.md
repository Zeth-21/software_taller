# Checklist de Puesta en Producción (Go-Live Runbook)

## 1. Base de Datos — Neon PostgreSQL
- [ ] Crear proyecto en **Neon** (región cercana a los usuarios, ej. `us-east-1` / `sa-east-1`).
- [ ] Habilitar **Connection Pooling (PgBouncer)** y crear una **Read Replica** para consultas analíticas de KPIs.
- [ ] Ejecutar migraciones iniciales y verificar tablas e índices:
  ```bash
  DATABASE_URL="<NEON_PRIMARY_DIRECT_URL>" pnpm db:migrate
  ```
- [ ] (Opcional en staging/demo) Cargar datos base:
  ```bash
  DATABASE_URL="<NEON_PRIMARY_DIRECT_URL>" pnpm db:seed
  ```

## 2. Caché — Upstash Redis
- [ ] Crear base de datos Redis global/regional en **Upstash**.
- [ ] Copiar `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.

## 3. Almacenamiento y Colas — Cloudflare Edge
- [ ] Crear Hyperdrive hacia Neon Primary:
  ```bash
  wrangler hyperdrive create sgit-pg-primary --connection-string="<NEON_PRIMARY_URL>"
  ```
  Pegar el `id` en `apps/api/wrangler.toml`.
- [ ] Crear bucket R2 y vincular dominio personalizado `assets.tudominio.com`:
  ```bash
  wrangler r2 bucket create sgit-assets-prod
  ```
- [ ] Crear cola y DLQ:
  ```bash
  wrangler queues create sgit-notifications-queue
  wrangler queues create sgit-notifications-dlq
  ```
  Descomentar bloques `[[queues.producers]]` y `[[queues.consumers]]` en `apps/api/wrangler.toml`.
- [ ] Cargar secrets en el Worker:
  ```bash
  cd apps/api
  wrangler secret put JWT_SECRET
  wrangler secret put UPSTASH_REDIS_REST_URL
  wrangler secret put UPSTASH_REDIS_REST_TOKEN
  wrangler secret put RESEND_API_KEY
  wrangler secret put R2_ACCOUNT_ID
  wrangler secret put R2_ACCESS_KEY_ID
  wrangler secret put R2_SECRET_ACCESS_KEY
  wrangler secret put DATABASE_READ_REPLICA_URL
  ```

## 4. Correo Transaccional — Resend
- [ ] Verificar dominio remitente (`DNS SPF/DKIM`) en Resend.
- [ ] Configurar `EMAIL_FROM` y `ADMIN_ALERT_EMAIL` en `apps/api/wrangler.toml`.

## 5. GitHub Actions CI/CD Secrets & Variables
En **Settings → Secrets and variables → Actions** del repositorio `Zeth-21/software_taller`:
- **Secrets:**
  - `CLOUDFLARE_API_TOKEN` (permisos Workers Scripts, Pages, Hyperdrive, R2)
  - `CLOUDFLARE_ACCOUNT_ID`
  - `DATABASE_URL` (Neon Primary para `pnpm db:migrate`)
- **Variables:**
  - `VITE_API_BASE_URL` = `https://api.tudominio.com`
  - `VITE_GOOGLE_MAPS_API_KEY` = *(opcional; si está vacío usa Leaflet + OpenStreetMap)*

## 6. DNS, WAF y Validación de Carga k6 (5k–10k VUs)
- [ ] Confirmar registros DNS con proxy naranja activo: `app.tudominio.com`, `api.tudominio.com`, `assets.tudominio.com`.
- [ ] Activar SSL/TLS **Full (Strict)** y reglas WAF de Rate Limiting.
- [ ] Durante la ventana de pruebas de estrés, habilitar temporalmente la regla WAF Skip para `X-Load-Test-Key` y ejecutar:
  1. `k6 run tests/load/smoke.js` (50 VUs)
  2. `k6 run tests/load/load.js` (1,000 VUs)
  3. `k6 run tests/load/stress.js` (5,000 VUs)
  4. `k6 cloud tests/load/spike.js` (10,000 VUs)
- [ ] Verificar SLO cumplido: `p(95) < 3,000 ms` y tasa de error `< 1%`.
- [ ] Deshabilitar o rotar `X-Load-Test-Key` al finalizar las pruebas.
