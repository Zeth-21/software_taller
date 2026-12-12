import {
  authenticateOnce,
  runWorkshopIteration,
  STANDARD_THRESHOLDS,
} from './lib/workload.js';

// Perfil 1: Smoke Test — 50 VUs durante 1 minuto
export const options = {
  vus: 50,
  duration: '1m',
  thresholds: STANDARD_THRESHOLDS,
};

export function setup() {
  return authenticateOnce();
}

export default function (data) {
  runWorkshopIteration(data);
}
