import http from 'k6/http';
import { check, sleep } from 'k6';

export const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:8787';
export const LOAD_TEST_KEY = __ENV.K6_LOAD_TEST_KEY || 'dev-load-test-bypass-key';
export const AUTH_EMAIL = __ENV.K6_AUTH_EMAIL || 'admin@autoservicio.pe';
export const AUTH_PASSWORD = __ENV.K6_AUTH_PASSWORD || 'Taller2026!';
export const SAMPLE_ORDER_CODE = __ENV.K6_SAMPLE_ORDER_CODE || 'OT-2026-000001';

export const STANDARD_THRESHOLDS = {
  http_req_duration: ['p(95)<3000'],
  http_req_failed: ['rate<0.01'],
};

export function baseHeaders(token) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Load-Test-Key': LOAD_TEST_KEY,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Ejecutado una sola vez antes del ramp-up para obtener un JWT reutilizable
 * (evita saturar PBKDF2 en cada iteración de VU y refleja tráfico real con sesiones JWT).
 */
export function authenticateOnce() {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email: AUTH_EMAIL, password: AUTH_PASSWORD }),
    { headers: baseHeaders(), tags: { endpoint: 'auth_login' } },
  );

  check(res, {
    'setup login status 200': (r) => r.status === 200,
  });

  if (res.status !== 200) {
    return { token: null };
  }

  const body = res.json();
  return { token: body.accessToken || null };
}

/**
 * Mezcla realista de tráfico concurrente de AutoServicio Total:
 * - 40% Consulta de tablero Kanban (cacheado Redis 30s)
 * - 25% Consulta pública de seguimiento de orden por cliente (cacheado Redis 60s)
 * - 20% Consulta catálogo de repuestos (cacheado Redis 30s)
 * - 15% Consulta dashboard KPIs (Read Replica + Redis 60s)
 */
export function runWorkshopIteration(data) {
  const roll = Math.random();
  const headers = baseHeaders(data && data.token);

  if (roll < 0.4 && data && data.token) {
    const res = http.get(`${BASE_URL}/api/v1/orders?page=1&pageSize=50`, {
      headers,
      tags: { endpoint: 'orders_kanban' },
    });
    check(res, { 'kanban status 200': (r) => r.status === 200 });
  } else if (roll < 0.65) {
    const res = http.get(`${BASE_URL}/api/v1/orders/track/${SAMPLE_ORDER_CODE}`, {
      headers: baseHeaders(),
      tags: { endpoint: 'orders_track' },
    });
    check(res, { 'track status 200 or 404': (r) => r.status === 200 || r.status === 404 });
  } else if (roll < 0.85 && data && data.token) {
    const res = http.get(`${BASE_URL}/api/v1/inventory/parts`, {
      headers,
      tags: { endpoint: 'inventory_parts' },
    });
    check(res, { 'parts status 200': (r) => r.status === 200 });
  } else if (data && data.token) {
    const res = http.get(`${BASE_URL}/api/v1/reports/kpis`, {
      headers,
      tags: { endpoint: 'reports_kpis' },
    });
    check(res, { 'kpis status 200': (r) => r.status === 200 });
  } else {
    const res = http.get(`${BASE_URL}/health`, {
      headers: baseHeaders(),
      tags: { endpoint: 'health' },
    });
    check(res, { 'health status 200': (r) => r.status === 200 });
  }

  // Think time realista entre 1 y 3 segundos
  sleep(1 + Math.random() * 2);
}
