import {
  authenticateOnce,
  runWorkshopIteration,
  STANDARD_THRESHOLDS,
} from './lib/workload.js';

// Perfil 4: Spike Test — Pico sostenido hasta 10,000 VUs
export const options = {
  stages: [
    { duration: '30s', target: 2000 },
    { duration: '1m', target: 10000 },
    { duration: '3m', target: 10000 },
    { duration: '1m', target: 1000 },
    { duration: '30s', target: 0 },
  ],
  thresholds: STANDARD_THRESHOLDS,
};

export function setup() {
  return authenticateOnce();
}

export default function (data) {
  runWorkshopIteration(data);
}
