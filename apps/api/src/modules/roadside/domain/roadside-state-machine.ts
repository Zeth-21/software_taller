import type { RoadsideStatus } from '@sgit/contracts';
import { Errors } from '../../../shared/errors/problem-details.js';

const ALLOWED_ROADSIDE_TRANSITIONS: Record<RoadsideStatus, readonly RoadsideStatus[]> = {
  SOLICITADO: ['ASIGNADO'],
  ASIGNADO: ['EN_CAMINO'],
  EN_CAMINO: ['TRASLADADO_A_TALLER'],
  TRASLADADO_A_TALLER: [],
};

export function canTransitionRoadside(from: RoadsideStatus, to: RoadsideStatus): boolean {
  return ALLOWED_ROADSIDE_TRANSITIONS[from].includes(to);
}

export function assertValidRoadsideTransition(from: RoadsideStatus, to: RoadsideStatus): void {
  if (!canTransitionRoadside(from, to)) {
    throw Errors.unprocessable(
      '/errors/invalid-state-transition',
      'Invalid Roadside State Transition',
      `Transición de auxilio vial no permitida: ${from} → ${to}`,
    );
  }
}

/**
 * Distancia Haversine en kilómetros entre dos coordenadas geográficas.
 */
export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Number((2 * R * Math.asin(Math.sqrt(h))).toFixed(3));
}
