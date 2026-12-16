# Especificación SDD — Módulo 06: Rendimiento, Caché Multinivel, Rate Limiting y Cola Persistente (Plan Free)

## 1. Propósito y Restricción de Costo
Optimizar la latencia y resiliencia de **CarFix Pro** (`carfixpro.dev` / `api.carfixpro.dev`) manteniéndose **100% dentro del Plan Free** de Cloudflare Workers, Upstash Redis y Neon PostgreSQL.

---

## 2. Caché Multinivel (L1 Isolate + L2 Upstash Redis + Edge CDN)
- **L1 (Memoria del Isolate Worker):** caché acotada (`max 500` entradas, TTL máximo `8s`) compartida entre peticiones en el mismo isolate caliente. Responde en `< 1 ms` sin viajes HTTP a Upstash.
- **L2 (Upstash Redis distribuido):** caché compartida entre todos los nodos globales (`30s` Kanban/Inventario, `60s` KPIs/Tracking).
- **Caché Negativa Local en Honeypot:** las IPs limpias se cachean `5s` en RAM local del isolate (`0` escrituras en Redis), eliminando viajes repetitivos a Upstash en tráfico legítimo.
- **Edge CDN (`Cache-Control`):** `GET /api/v1/orders/track/{code}` emite `Cache-Control: public, max-age=15, s-maxage=30, stale-while-revalidate=60` para caché directo en el CDN de Cloudflare.

---

## 3. Rate Limiting Distribuido (Ventana Fija en Redis)
Protege los endpoints públicos más sensibles sin activar reglas WAF de pago:
| Ruta | Método | Límite / IP | Ventana |
| :--- | :---: | :---: | :---: |
| `/api/v1/auth/login` | `POST` | 20 req | 60s |
| `/api/v1/auth/register` | `POST` | 10 req | 60s |
| `/api/v1/assistant/chat` | `POST` | 30 req | 60s |
| `/api/v1/orders/track/*` | `GET` | 60 req | 60s |

- Emite cabeceras estándar `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
- Al exceder el límite responde `429 Too Many Requests` (RFC 7807 `/errors/rate-limit-exceeded`) + `Retry-After`.
- Respeta exención `X-Load-Test-Key` para pruebas de carga autorizadas con k6.

---

## 4. Cola Persistente con Reintentos y DLQ (100% Plan Free)
- `ResilientWaitUntilQueue` intenta entregar la notificación de inmediato en segundo plano (`ctx.waitUntil`).
- Si el proveedor externo falla, persiste el trabajo en `queue:notifications:retry` (Upstash Redis).
- Un **Cloudflare Cron Trigger gratuito** (`*/5 * * * *`) ejecuta `scheduled()` y procesa reintentos con *backoff exponencial* (5m → 10m → 20m).
- Tras `3` intentos fallidos, mueve el evento a la **Dead Letter Queue** (`queue:notifications:dlq`) para auditoría.

---

## 5. Pruebas de Carga con Grafana k6
- Script listo en `tests/load/k6-carfixpro.js` con soporte para `API_BASE_URL` (default `https://api.carfixpro.dev`) y `LOAD_TEST_KEY`.
