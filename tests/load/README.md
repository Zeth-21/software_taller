# Pruebas de Carga y Estrés — Grafana k6 (50 a 10,000 VUs)

Umbrales obligatorios (SLO):
- `http_req_duration`: `p(95) < 3,000 ms`
- `http_req_failed`: `rate < 1%` (`< 0.01`)

## Variables de Entorno
- `K6_BASE_URL`: URL del backend (ej. `https://api.tudominio.com` o `http://localhost:8787`)
- `K6_LOAD_TEST_KEY`: Clave del header `X-Load-Test-Key` configurada en la regla WAF de Cloudflare
- `K6_AUTH_EMAIL` / `K6_AUTH_PASSWORD`: Credenciales de prueba
- `K6_SAMPLE_ORDER_CODE`: Código de orden existente para tracking público (default `OT-2026-000001`)

## Comandos de Ejecución

```bash
# 1. Smoke (50 VUs, 1 min)
k6 run -e K6_BASE_URL=https://api.tudominio.com -e K6_LOAD_TEST_KEY=tu_clave tests/load/smoke.js

# 2. Load (1,000 VUs, 5 min)
k6 run -e K6_BASE_URL=https://api.tudominio.com -e K6_LOAD_TEST_KEY=tu_clave tests/load/load.js

# 3. Stress (hasta 5,000 VUs)
k6 run -e K6_BASE_URL=https://api.tudominio.com -e K6_LOAD_TEST_KEY=tu_clave tests/load/stress.js

# 4. Spike (hasta 10,000 VUs — recomendado ejecutar en Grafana Cloud k6 o k6 Operator distribuido)
k6 cloud -e K6_BASE_URL=https://api.tudominio.com -e K6_LOAD_TEST_KEY=tu_clave tests/load/spike.js
```
