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

export function generateWorkOrderCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(2));
  const num = ((((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0)) % 9000) + 1000;
  return `CF-${num}`;
}
