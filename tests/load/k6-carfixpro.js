import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Script de prueba de carga controlada para CarFix Pro (https://api.carfixpro.dev).
 * Uso recomendado (Plan Free friendly):
 *   k6 run -e LOAD_TEST_KEY=mi-clave-k6 tests/load/k6-carfixpro.js
 *
 * Para subir la carga (ej. 200 VUs):
 *   k6 run -e TARGET_VUS=200 -e LOAD_TEST_KEY=mi-clave-k6 tests/load/k6-carfixpro.js
 */
const API_BASE = __ENV.API_BASE_URL || 'https://api.carfixpro.dev';
const LOAD_TEST_KEY = __ENV.LOAD_TEST_KEY || 'carfixpro-k6-local';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 50);
const TEST_EMAIL = __ENV.TEST_EMAIL || '';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || '';

export const options = {
  stages: [
    { duration: '15s', target: Math.max(5, Math.floor(TARGET_VUS / 4)) },
    { duration: '30s', target: TARGET_VUS },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.02'],
  },
};

const commonHeaders = {
  'X-Load-Test-Key': LOAD_TEST_KEY,
  'Content-Type': 'application/json',
};

export function setup() {
  if (!TEST_EMAIL || !TEST_PASSWORD) return { token: null };
  const res = http.post(
    `${API_BASE}/api/v1/auth/login`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: commonHeaders },
  );
  if (res.status === 200) {
    const body = res.json();
    return { token: body?.accessToken ?? null };
  }
  return { token: null };
}

export default function (data) {
  const healthRes = http.get(`${API_BASE}/health`, { headers: commonHeaders });
  check(healthRes, {
    'health status 200': (r) => r.status === 200,
  });

  const trackRes = http.get(`${API_BASE}/api/v1/orders/track/ABC-123`, {
    headers: commonHeaders,
  });
  check(trackRes, {
    'track responde 200 o 404': (r) => r.status === 200 || r.status === 404,
  });

  if (data && data.token) {
    const authHeaders = { ...commonHeaders, Authorization: `Bearer ${data.token}` };
    const ordersRes = http.get(`${API_BASE}/api/v1/orders?page=1&pageSize=20`, {
      headers: authHeaders,
    });
    check(ordersRes, { 'orders 200': (r) => r.status === 200 });

    const kpisRes = http.get(`${API_BASE}/api/v1/reports/kpis`, { headers: authHeaders });
    check(kpisRes, { 'kpis 200': (r) => r.status === 200 });
  }

  sleep(0.5);
}
