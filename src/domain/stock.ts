export function availableQty(onHand: number, reserved: number): number {
  return onHand - reserved;
}

/** Sắp hết hàng khi available <= reorder_level. */
export function isLowStock(onHand: number, reserved: number, reorderLevel: number): boolean {
  return availableQty(onHand, reserved) <= reorderLevel;
}
