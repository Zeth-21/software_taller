import {
  authenticateOnce,
  runWorkshopIteration,
  STANDARD_THRESHOLDS,
} from './lib/workload.js';

// Perfil 3: Stress Test — Rampa progresiva hasta 5,000 VUs
export const options = {
  stages: [
    { duration: '1m', target: 1000 },
    { duration: '2m', target: 2500 },
    { duration: '2m', target: 5000 },
    { duration: '3m', target: 5000 },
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
