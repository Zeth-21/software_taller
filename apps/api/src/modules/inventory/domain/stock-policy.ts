import type { OrderPartAllocation } from '@sgit/contracts';

/**
 * Ordena y consolida asignaciones de repuestos por `partId ASC` para prevenir
 * deadlocks en PostgreSQL cuando múltiples órdenes compiten por los mismos repuestos.
 */
export function normalizePartAllocations(
  items: readonly OrderPartAllocation[],
): OrderPartAllocation[] {
  const map = new Map<string, number>();
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error(`Cantidad inválida para repuesto ${item.partId}`);
    }
    map.set(item.partId, (map.get(item.partId) ?? 0) + item.quantity);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([partId, quantity]) => ({ partId, quantity }));
}

export function shouldTriggerLowStockAlert(stockCurrent: number, stockMin: number): boolean {
  return stockCurrent <= stockMin;
}
