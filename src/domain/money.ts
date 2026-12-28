export const DISCOUNT_STEPS = [10, 20, 30, 50] as const;

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function priceAtDiscount(normalPrice: number, percent: number): number {
  return roundMoney(normalPrice * (1 - percent / 100));
}

export function isBelowCost(price: number, unitCost: number): boolean {
  return roundMoney(price) < roundMoney(unitCost);
}

/** Discount steps as the expiry date gets closer. */
export function discountPercentFor(daysLeft: number): number {
  if (daysLeft <= 0) return 50;
  if (daysLeft === 1) return 30;
  if (daysLeft === 2) return 20;
  return 10;
}

/** A bundle goes one step deeper than a plain discount and needs at least 2 units from the same batch. */
export function bundlePercentFor(daysLeft: number): number {
  return Math.min(50, discountPercentFor(daysLeft) + 5);
}
