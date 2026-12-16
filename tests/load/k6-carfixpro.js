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

export const options = {
  stages: [
    { duration: '15s', target: Math.max(5, Math.floor(TARGET_VUS / 4)) },
    { duration: '30s', target: TARGET_VUS },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<400'],
    http_req_failed: ['rate<0.02'],
  },
};

const commonHeaders = {
  'X-Load-Test-Key': LOAD_TEST_KEY,
  'Content-Type': 'application/json',
};

export default function () {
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

  sleep(0.5);
}
