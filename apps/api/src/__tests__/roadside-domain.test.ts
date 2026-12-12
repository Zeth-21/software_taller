import { describe, expect, it } from 'vitest';
import {
  assertValidRoadsideTransition,
  canTransitionRoadside,
  haversineDistanceKm,
} from '../modules/roadside/domain/roadside-state-machine.js';

describe('Roadside State Machine & Geo', () => {
  it('permite solo transiciones secuenciales válidas', () => {
    expect(canTransitionRoadside('SOLICITADO', 'ASIGNADO')).toBe(true);
    expect(canTransitionRoadside('ASIGNADO', 'EN_CAMINO')).toBe(true);
    expect(canTransitionRoadside('EN_CAMINO', 'TRASLADADO_A_TALLER')).toBe(true);
    expect(canTransitionRoadside('SOLICITADO', 'TRASLADADO_A_TALLER')).toBe(false);
    expect(canTransitionRoadside('TRASLADADO_A_TALLER', 'EN_CAMINO')).toBe(false);
  });

  it('lanza error 422 en transición inválida', () => {
    expect(() => assertValidRoadsideTransition('SOLICITADO', 'EN_CAMINO')).toThrow(
      /no permitida/i,
    );
  });

  it('calcula distancia Haversine aproximada entre dos puntos de Lima', () => {
    const km = haversineDistanceKm(
      { lat: -12.046374, lng: -77.042793 },
      { lat: -12.119142, lng: -77.034905 },
    );
    expect(km).toBeGreaterThan(7.5);
    expect(km).toBeLessThan(9.0);
  });
});
