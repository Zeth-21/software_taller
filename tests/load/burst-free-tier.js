import http from 'k6/http';
import { check, sleep } from 'k6';
import {
  authenticateOnce,
  BASE_URL,
  baseHeaders,
  SAMPLE_ORDER_CODE,
  STANDARD_THRESHOLDS,
} from './lib/workload.js';

const TARGET_VUS = Number(__ENV.TARGET_VUS || 2000);

// Perfil calibrado para validar picos reales de 2,000 / 5,000 / 8,000 VUs
// manteniendo el consumo total por debajo del límite diario de Cloudflare Workers Free (100k req/día).
export const options = {
  stages: [
    { duration: '10s', target: Math.round(TARGET_VUS * 0.4) },
    { duration: '15s', target: TARGET_VUS },
    { duration: '15s', target: TARGET_VUS },
    { duration: '10s', target: 0 },
  ],
  thresholds: STANDARD_THRESHOLDS,
};

export function setup() {
  return authenticateOnce();
}

export default function (data) {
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
  }

  // Think time realista (4-6s) para validar concurrencia alta sin agotar cuota Free Tier
  sleep(4 + Math.random() * 2);
}
