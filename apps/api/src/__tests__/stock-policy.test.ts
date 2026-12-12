import { describe, expect, it } from 'vitest';
import {
  normalizePartAllocations,
  shouldTriggerLowStockAlert,
} from '../modules/inventory/domain/stock-policy.js';

describe('Inventory Stock Policy', () => {
  it('consolida repuestos duplicados y los ordena determinísticamente por partId ASC', () => {
    const result = normalizePartAllocations([
      { partId: 'b-part', quantity: 2 },
      { partId: 'a-part', quantity: 1 },
      { partId: 'b-part', quantity: 3 },
    ]);

    expect(result).toEqual([
      { partId: 'a-part', quantity: 1 },
      { partId: 'b-part', quantity: 5 },
    ]);
  });

  it('rechaza cantidades no positivas', () => {
    expect(() => normalizePartAllocations([{ partId: 'a-part', quantity: 0 }])).toThrow();
    expect(() => normalizePartAllocations([{ partId: 'a-part', quantity: -2 }])).toThrow();
  });

  it('dispara alerta cuando stock_current <= stock_min', () => {
    expect(shouldTriggerLowStockAlert(5, 5)).toBe(true);
    expect(shouldTriggerLowStockAlert(2, 5)).toBe(true);
    expect(shouldTriggerLowStockAlert(6, 5)).toBe(false);
  });
});
