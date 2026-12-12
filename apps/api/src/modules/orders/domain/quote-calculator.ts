export function calculatePartsSubtotal(
  parts: readonly { quantity: number; unitPriceSnapshot: number }[],
): number {
  const sum = parts.reduce((acc, item) => acc + item.quantity * item.unitPriceSnapshot, 0);
  return Number(sum.toFixed(2));
}

export function calculateUpdatedQuoteTotal(
  currentQuoteTotal: number,
  addedPartQuantity: number,
  addedPartUnitPrice: number,
): number {
  return Number((currentQuoteTotal + addedPartQuantity * addedPartUnitPrice).toFixed(2));
}

export function generateWorkOrderCode(now = new Date()): string {
  const year = now.getUTCFullYear();
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  const num = (((bytes[0] ?? 0) << 16) | ((bytes[1] ?? 0) << 8) | (bytes[2] ?? 0)) % 1_000_000;
  return `OT-${year}-${String(num).padStart(6, '0')}`;
}
