import { describe, expect, it } from 'vitest';
import {
  normalizePartAllocations,
  shouldTriggerLowStockAlert,
} from '../modules/inventory/domain/stock-policy.js';
import { WaitUntilNotificationQueue } from '../shared/queue/notification-queue.js';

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

describe('WaitUntilNotificationQueue (Free Tier Adapter)', () => {
  it('programa el envío en segundo plano vía waitUntil sin bloquear ni propagar errores', async () => {
    const scheduled: Promise<unknown>[] = [];
    const queue = new WaitUntilNotificationQueue(
      (p) => {
        scheduled.push(p);
      },
      async () => {
        throw new Error('Resend temporalmente caído');
      },
    );

    await queue.enqueue({
      type: 'LOW_STOCK_ALERT',
      partId: '66666666-6666-4666-8666-666666666666',
      sku: 'FLT-001',
      partName: 'Filtro',
      stockCurrent: 1,
      stockMin: 5,
      occurredAt: new Date().toISOString(),
    });

    expect(scheduled).toHaveLength(1);
    await expect(Promise.all(scheduled)).resolves.toBeDefined();
  });
});
