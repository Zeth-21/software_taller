import {
  authenticateOnce,
  runWorkshopIteration,
  STANDARD_THRESHOLDS,
} from './lib/workload.js';

// Perfil 2: Load Test — 1,000 VUs durante 5 minutos
export const options = {
  stages: [
    { duration: '1m', target: 1000 },
    { duration: '3m', target: 1000 },
    { duration: '1m', target: 0 },
  ],
  thresholds: STANDARD_THRESHOLDS,
};

export function setup() {
  return authenticateOnce();
}

export default function (data) {
  runWorkshopIteration(data);
}
