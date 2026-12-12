import { describe, expect, it } from 'vitest';
import {
  assertValidOrderTransition,
  canTransitionStatus,
  isTerminalStatus,
} from '../modules/orders/domain/order-state-machine.js';
import {
  calculatePartsSubtotal,
  calculateUpdatedQuoteTotal,
  generateWorkOrderCode,
} from '../modules/orders/domain/quote-calculator.js';

describe('Order State Machine', () => {
  it('permite el flujo feliz completo paso a paso', () => {
    expect(canTransitionStatus('RECEPCION', 'DIAGNOSTICO')).toBe(true);
    expect(canTransitionStatus('DIAGNOSTICO', 'PENDIENTE_APROBACION')).toBe(true);
    expect(canTransitionStatus('PENDIENTE_APROBACION', 'EN_REPARACION')).toBe(true);
    expect(canTransitionStatus('EN_REPARACION', 'LISTO_PARA_ENTREGA')).toBe(true);
    expect(canTransitionStatus('LISTO_PARA_ENTREGA', 'ENTREGADO')).toBe(true);
  });

  it('rechaza saltos inválidos (ej. PENDIENTE_APROBACION -> ENTREGADO)', () => {
    expect(canTransitionStatus('PENDIENTE_APROBACION', 'ENTREGADO')).toBe(false);
    expect(canTransitionStatus('RECEPCION', 'EN_REPARACION')).toBe(false);
    expect(canTransitionStatus('ENTREGADO', 'RECEPCION')).toBe(false);
  });

  it('identifica correctamente estados terminales', () => {
    expect(isTerminalStatus('ENTREGADO')).toBe(true);
    expect(isTerminalStatus('CANCELADA_SIN_REPARACION')).toBe(true);
    expect(isTerminalStatus('EN_REPARACION')).toBe(false);
  });

  it('exige técnico asignado para pasar a DIAGNOSTICO', () => {
    expect(() =>
      assertValidOrderTransition({
        from: 'RECEPCION',
        to: 'DIAGNOSTICO',
        actorRole: 'RECEPCION',
        technicianId: null,
        quoteApproved: false,
        diagnosisNotes: null,
      }),
    ).toThrow(/técnico responsable/i);
  });

  it('exige aprobación del cliente antes de pasar a EN_REPARACION', () => {
    expect(() =>
      assertValidOrderTransition({
        from: 'PENDIENTE_APROBACION',
        to: 'EN_REPARACION',
        actorRole: 'RECEPCION',
        technicianId: 'tech-1',
        quoteApproved: false,
        diagnosisNotes: 'Freno desgastado',
      }),
    ).toThrow(/aprobar la cotización/i);
  });

  it('bloquea transiciones por rol no autorizado (ej. CLIENTE pasando a LISTO_PARA_ENTREGA)', () => {
    expect(() =>
      assertValidOrderTransition({
        from: 'EN_REPARACION',
        to: 'LISTO_PARA_ENTREGA',
        actorRole: 'CLIENTE',
        technicianId: 'tech-1',
        quoteApproved: true,
        diagnosisNotes: 'Ok',
      }),
    ).toThrow(/no puede ejecutar/i);
  });
});

describe('Quote Calculator & Order Code', () => {
  it('calcula subtotales y actualizaciones con precisión a 2 decimales', () => {
    expect(
      calculatePartsSubtotal([
        { quantity: 2, unitPriceSnapshot: 45.5 },
        { quantity: 1, unitPriceSnapshot: 180.25 },
      ]),
    ).toBe(271.25);

    expect(calculateUpdatedQuoteTotal(271.25, 3, 15.1)).toBe(316.55);
  });

  it('genera código de orden con formato OT-YYYY-XXXXXX', () => {
    const code = generateWorkOrderCode(new Date('2026-06-15T00:00:00Z'));
    expect(code).toMatch(/^OT-2026-\d{6}$/);
  });
});
