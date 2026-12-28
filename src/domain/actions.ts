import { addDaysKey, isDateKey, toDateKey } from './dates';
import {
  getDaysLeft,
  isBlocked,
  isExpiredUseBy,
  isPastBestBefore,
  isSellableStock,
  sortBatchesFefo,
  type BatchRisk,
} from './forecast';
import { bundlePercentFor, discountPercentFor, priceAtDiscount, roundMoney, roundQty } from './money';
import type {
  AppState,
  Batch,
  Condition,
  DateKey,
  DateType,
  Donation,
  ExpirySource,
  Offer,
  OfferKind,
  Product,
  Sale,
  SaleLine,
  Unit,
  Waste,
  WasteReason,
} from './types';

export const UNITS: Unit[] = ['kg', 'g', 'L', 'loaf', 'bunch', 'each', 'packet'];

let fallbackId = 0;
function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  fallbackId += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackId}`;
}

/** All state is plain JSON, so this is a safe and simple clone for a small on-device data set. */
function cloneState(state: AppState): AppState {
  return JSON.parse(JSON.stringify(state)) as AppState;
}

/**
 * A product is sold out today when it has no sellable stock left.
 * Unsafe or expired stock does not count as sellable. Restocking the same day removes today's mark.
 */
function syncSoldOutToday(state: AppState, productId: string, today: DateKey): void {
  const hasSellable = state.batches.some(
    (batch) => batch.productId === productId && isSellableStock(batch, today),
  );
  const list = state.soldOutDays[productId] ?? [];
  const marked = list.includes(today);

  if (!hasSellable && !marked) {
    state.soldOutDays[productId] = [...list, today].sort();
  } else if (hasSellable && marked) {
    const next = list.filter((day) => day !== today);
    if (next.length > 0) state.soldOutDays[productId] = next;
    else delete state.soldOutDays[productId];
  }
}

export type AddBatchError =
  | 'product_required'
  | 'product_not_found'
  | 'product_name_required'
  | 'duplicate_product'
  | 'unit_required'
  | 'estimate_required'
  | 'estimate_invalid'
  | 'qty_invalid'
  | 'cost_invalid'
  | 'price_invalid'
  | 'date_received_invalid'
  | 'expiry_required'
  | 'expiry_before_received'
  | 'shelf_life_invalid';

export interface NewProductInput {
  name: string;
  unit: Unit;
  estimatedDailySales: number;
  emoji?: string;
}

export interface AddBatchInput {
  productId?: string | null;
  newProduct?: NewProductInput;
  qty: number;
  unitCost: number;
  sellingPrice: number;
  dateReceived: DateKey;
  dateType: DateType;
  expirySource: ExpirySource;
  printedExpiryDate?: DateKey;
  shelfLifeDays?: number;
  /** Optional new estimate for an existing product while it has under 3 days of history. */
  estimateUpdate?: number;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateAddBatchInput(
  state: AppState,
  input: AddBatchInput,
  today: DateKey,
): AddBatchError[] {
  const errors: AddBatchError[] = [];
  const existing = input.productId ? state.products.find((product) => product.id === input.productId) : undefined;

  if (input.productId) {
    if (!existing) errors.push('product_not_found');
  } else {
    const name = input.newProduct?.name?.trim() ?? '';
    if (!name) {
      errors.push('product_name_required');
    } else if (state.products.some((product) => product.name.trim().toLowerCase() === name.toLowerCase())) {
      errors.push('duplicate_product');
    }
    if (!input.newProduct || !UNITS.includes(input.newProduct.unit)) errors.push('unit_required');
    if (!input.newProduct || !isFiniteNumber(input.newProduct.estimatedDailySales)) {
      errors.push('estimate_required');
    } else if (input.newProduct.estimatedDailySales <= 0) {
      errors.push('estimate_invalid');
    }
  }

  if (input.estimateUpdate !== undefined) {
    if (!isFiniteNumber(input.estimateUpdate) || input.estimateUpdate <= 0) errors.push('estimate_invalid');
  }

  if (!isFiniteNumber(input.qty) || input.qty <= 0) errors.push('qty_invalid');
  if (!isFiniteNumber(input.unitCost) || input.unitCost < 0) errors.push('cost_invalid');
  if (!isFiniteNumber(input.sellingPrice) || input.sellingPrice <= 0) errors.push('price_invalid');

  if (!isDateKey(input.dateReceived) || input.dateReceived > today) {
    errors.push('date_received_invalid');
  }

  if (input.expirySource === 'printed') {
    if (!input.printedExpiryDate || !isDateKey(input.printedExpiryDate)) {
      errors.push('expiry_required');
    } else if (isDateKey(input.dateReceived) && input.printedExpiryDate < input.dateReceived) {
      errors.push('expiry_before_received');
    }
  } else if (
    !isFiniteNumber(input.shelfLifeDays) ||
    input.shelfLifeDays < 1 ||
    !Number.isInteger(input.shelfLifeDays)
  ) {
    errors.push('shelf_life_invalid');
  }

  return [...new Set(errors)];
}

export interface AddBatchResult {
  state: AppState;
  batch: Batch;
  product: Product;
  createdProduct: boolean;
}

/** Add a batch. For a new product the trader's estimate is required and history starts today. */
export function addBatch(state: AppState, input: AddBatchInput, now: Date): AddBatchResult {
  const today = toDateKey(now);
  const errors = validateAddBatchInput(state, input, today);
  if (errors.length > 0) throw new Error(errors.join(','));

  const next = cloneState(state);
  const iso = now.toISOString();
  let product = input.productId ? next.products.find((item) => item.id === input.productId) : undefined;
  let createdProduct = false;

  if (!product) {
    const fresh = input.newProduct!;
    product = {
      id: makeId('p'),
      name: fresh.name.trim(),
      unit: fresh.unit,
      emoji: fresh.emoji?.trim() || '🧺',
      estimatedDailySales: fresh.estimatedDailySales,
      historyStartDate: today,
      createdAt: iso,
      sample: false,
    };
    next.products.push(product);
    createdProduct = true;
  } else if (input.estimateUpdate !== undefined) {
    product.estimatedDailySales = input.estimateUpdate;
  }

  const expiryDate =
    input.expirySource === 'printed'
      ? input.printedExpiryDate!
      : addDaysKey(input.dateReceived, input.shelfLifeDays!);
  const qty = roundQty(input.qty);

  const batch: Batch = {
    id: makeId('b'),
    productId: product.id,
    qtyReceived: qty,
    qtyRemaining: qty,
    unit: product.unit,
    unitCost: roundMoney(input.unitCost),
    sellingPrice: roundMoney(input.sellingPrice),
    dateReceived: input.dateReceived,
    dateType: input.dateType,
    expiryDate,
    expirySource: input.expirySource,
    shelfLifeDays: input.expirySource === 'estimated' ? input.shelfLifeDays : undefined,
    condition: 'unchecked',
    offer: null,
    movedToFrontAt: null,
    createdAt: iso,
    sample: false,
  };

  next.batches.push(batch);
  syncSoldOutToday(next, product.id, today);
  return { state: next, batch, product, createdProduct };
}

export type ConditionError = 'batch_not_found' | 'invalid_condition';

/**
 * Save a visual condition check. A spoiled batch loses any live offer and is blocked from sale and donation.
 */
export function applyCondition(
  state: AppState,
  batchId: string,
  condition: Condition,
  now: Date,
): AppState {
  const found = state.batches.find((batch) => batch.id === batchId);
  if (!found) throw new Error('batch_not_found');
  if (!['unchecked', 'good', 'spoiled'].includes(condition)) throw new Error('invalid_condition');

  const next = cloneState(state);
  const batch = next.batches.find((item) => item.id === batchId)!;
  batch.condition = condition;
  if (condition === 'spoiled') batch.offer = null;
  syncSoldOutToday(next, batch.productId, toDateKey(now));
  return next;
}

export type OfferError =
  | 'batch_not_found'
  | 'qty_unavailable'
  | 'condition_check_required'
  | 'not_safe_to_sell'
  | 'invalid_percent';

export interface ApplyOfferResult {
  state: AppState;
  offer: Offer;
  belowCost: boolean;
}

/**
 * Put a discount or bundle on one batch.
 * Requires a passed visual check and sellable stock. A below-cost price is allowed, but the result flags it for a warning.
 */
export function applyOffer(
  state: AppState,
  batchId: string,
  kind: OfferKind,
  percent: number,
  now: Date,
): ApplyOfferResult {
  const today = toDateKey(now);
  const found = state.batches.find((batch) => batch.id === batchId);
  if (!found) throw new Error('batch_not_found');
  if (found.qtyRemaining <= 0) throw new Error('qty_unavailable');
  // Unsafe stock is rejected before the check rule: no visual check can make it sellable.
  if (isBlocked(found, today)) throw new Error('not_safe_to_sell');
  if (found.condition !== 'good') throw new Error('condition_check_required');
  if (!isFiniteNumber(percent) || percent <= 0 || percent > 90) throw new Error('invalid_percent');

  const price = priceAtDiscount(found.sellingPrice, percent);
  const offer: Offer = {
    kind,
    percent,
    price,
    minQty: kind === 'bundle' ? 2 : 1,
    appliedAt: now.toISOString(),
  };

  const next = cloneState(state);
  const batch = next.batches.find((item) => item.id === batchId)!;
  batch.offer = offer;
  return { state: next, offer, belowCost: price < batch.unitCost };
}

/** "Move to front" is a shelf instruction. It changes no stock, but is recorded for today. */
export function markMovedToFront(state: AppState, batchId: string, now: Date): AppState {
  const found = state.batches.find((batch) => batch.id === batchId);
  if (!found) throw new Error('batch_not_found');
  const next = cloneState(state);
  const batch = next.batches.find((item) => item.id === batchId)!;
  batch.movedToFrontAt = now.toISOString();
  return next;
}

export type SaleError = 'product_not_found' | 'invalid_qty' | 'insufficient_stock';

export interface RecordSaleResult {
  state: AppState;
  sale: Sale | null;
  error?: SaleError;
}

/**
 * Record a sale and deplete batches first-expiry, first-out.
 * Blocked stock and unchecked past best-before stock are skipped.
 * A bundle price applies only to units taken from one batch when the take is at least the bundle minimum.
 */
export function recordSale(state: AppState, productId: string, qty: number, now: Date): RecordSaleResult {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return { state, sale: null, error: 'product_not_found' };
  if (!isFiniteNumber(qty) || qty <= 0) return { state, sale: null, error: 'invalid_qty' };

  const today = toDateKey(now);
  const next = cloneState(state);
  const sellable = sortBatchesFefo(
    next.batches.filter(
      (batch) => batch.productId === productId && batch.qtyRemaining > 0 && isSellableStock(batch, today),
    ),
  );
  const available = sellable.reduce((sum, batch) => sum + batch.qtyRemaining, 0);
  if (qty > available + 1e-9) return { state, sale: null, error: 'insufficient_stock' };

  let remaining = roundQty(qty);
  const lines: SaleLine[] = [];
  let total = 0;

  for (const batch of sellable) {
    if (remaining <= 1e-9) break;
    const take = roundQty(Math.min(batch.qtyRemaining, remaining));
    if (take <= 0) continue;

    const normalPrice = roundMoney(batch.sellingPrice);
    let paidPrice = normalPrice;
    let offerKind: OfferKind | null = null;
    let offerPercent = 0;
    let moneySaved = 0;
    const offer = batch.offer;

    if (offer) {
      const applies = offer.kind === 'discount' ? true : take + 1e-9 >= offer.minQty;
      if (applies) {
        paidPrice = roundMoney(offer.price);
        offerKind = offer.kind;
        offerPercent = offer.percent;
        moneySaved = roundMoney(Math.max(0, normalPrice - paidPrice) * take);
      }
    }

    batch.qtyRemaining = roundQty(batch.qtyRemaining - take);
    if (batch.qtyRemaining <= 0) {
      batch.qtyRemaining = 0;
      batch.offer = null;
    }

    lines.push({
      batchId: batch.id,
      productId,
      qty: take,
      normalPrice,
      paidPrice,
      offerKind,
      offerPercent,
      moneySaved,
    });
    total += paidPrice * take;
    remaining = roundQty(remaining - take);
  }

  const iso = now.toISOString();
  const sale: Sale = {
    id: makeId('s'),
    at: iso,
    date: today,
    lines,
    total: roundMoney(total),
    sample: false,
  };
  next.sales.push(sale);
  syncSoldOutToday(next, productId, today);
  return { state: next, sale };
}

/** Record a donation of safe, checked stock. Donations never count as sales or as money saved. */
export function recordDonation(
  state: AppState,
  batchId: string,
  qty: number,
  now: Date,
): { state: AppState; donation: Donation } {
  const today = toDateKey(now);
  const found = state.batches.find((batch) => batch.id === batchId);
  if (!found) throw new Error('batch_not_found');
  if (!isFiniteNumber(qty) || qty <= 0) throw new Error('invalid_qty');
  const amount = roundQty(qty);
  if (amount > found.qtyRemaining + 1e-9) throw new Error('insufficient_stock');
  // Unsafe stock can never be donated, whatever its condition field says.
  if (isBlocked(found, today)) throw new Error('not_safe_to_donate');
  if (found.condition !== 'good') throw new Error('condition_check_required');

  const next = cloneState(state);
  const batch = next.batches.find((item) => item.id === batchId)!;
  batch.qtyRemaining = roundQty(batch.qtyRemaining - amount);
  if (batch.qtyRemaining <= 0) {
    batch.qtyRemaining = 0;
    batch.offer = null;
  }
  const donation: Donation = {
    id: makeId('d'),
    at: now.toISOString(),
    date: today,
    productId: batch.productId,
    batchId,
    qty: amount,
    sample: false,
  };
  next.donations.push(donation);
  syncSoldOutToday(next, batch.productId, today);
  return { state: next, donation };
}

/** Record waste against one batch. Waste is kept separate from sales and never adds money saved. */
export function recordWaste(
  state: AppState,
  batchId: string,
  qty: number,
  reason: WasteReason,
  now: Date,
): { state: AppState; waste: Waste } {
  const today = toDateKey(now);
  const found = state.batches.find((batch) => batch.id === batchId);
  if (!found) throw new Error('batch_not_found');
  if (!isFiniteNumber(qty) || qty <= 0) throw new Error('invalid_qty');
  const amount = roundQty(qty);
  if (amount > found.qtyRemaining + 1e-9) throw new Error('insufficient_stock');

  const next = cloneState(state);
  const batch = next.batches.find((item) => item.id === batchId)!;
  batch.qtyRemaining = roundQty(batch.qtyRemaining - amount);
  if (batch.qtyRemaining <= 0) {
    batch.qtyRemaining = 0;
    batch.offer = null;
  }
  if (reason === 'spoiled') {
    batch.condition = 'spoiled';
    batch.offer = null;
  }
  const waste: Waste = {
    id: makeId('w'),
    at: now.toISOString(),
    date: today,
    productId: batch.productId,
    batchId,
    qty: amount,
    reason,
    sample: false,
  };
  next.waste.push(waste);
  syncSoldOutToday(next, batch.productId, today);
  return { state: next, waste };
}

/** Dispose of all stock left in a batch as waste. Used for expired use-by or spoiled food. */
export function disposeBatch(
  state: AppState,
  batchId: string,
  reason: WasteReason,
  now: Date,
): { state: AppState; waste: Waste } {
  const found = state.batches.find((batch) => batch.id === batchId);
  if (!found) throw new Error('batch_not_found');
  if (found.qtyRemaining <= 0) throw new Error('insufficient_stock');
  return recordWaste(state, batchId, found.qtyRemaining, reason, now);
}

export interface EndOfDayResult {
  state: AppState;
  /** One waste line per product, for shortages found at the count. */
  shortages: Waste[];
  /** Quantity added back to the latest-expiry batch for each product with a surplus. */
  surpluses: Array<{ productId: string; qty: number }>;
}

/**
 * Quick end-of-day count.
 * - Lower than book: the shortage is removed first-expiry first-out and recorded as waste, not as a sale.
 * - Higher than book: the surplus is added to the batch with the latest expiry.
 * - Sold-out marks for today are refreshed for every product from its sellable stock.
 */
export function reconcileEndOfDay(
  state: AppState,
  counts: Record<string, number>,
  now: Date,
): EndOfDayResult {
  const today = toDateKey(now);
  const next = cloneState(state);
  const iso = now.toISOString();
  const shortages: Waste[] = [];
  const surpluses: Array<{ productId: string; qty: number }> = [];

  for (const [productId, rawActual] of Object.entries(counts)) {
    if (!isFiniteNumber(rawActual) || rawActual < 0) continue;
    const product = next.products.find((item) => item.id === productId);
    if (!product) continue;

    const batches = next.batches.filter((batch) => batch.productId === productId);
    const expected = roundQty(batches.reduce((sum, batch) => sum + batch.qtyRemaining, 0));
    const actual = roundQty(rawActual);
    const diff = roundQty(actual - expected);
    if (Math.abs(diff) < 1e-9) continue;

    if (diff < 0) {
      let shortage = roundQty(-diff);
      let removed = 0;
      for (const batch of sortBatchesFefo(batches.filter((item) => item.qtyRemaining > 0))) {
        if (shortage <= 1e-9) break;
        const take = roundQty(Math.min(batch.qtyRemaining, shortage));
        batch.qtyRemaining = roundQty(batch.qtyRemaining - take);
        if (batch.qtyRemaining <= 0) {
          batch.qtyRemaining = 0;
          batch.offer = null;
        }
        shortage = roundQty(shortage - take);
        removed = roundQty(removed + take);
      }
      if (removed > 0) {
        const waste: Waste = {
          id: makeId('w'),
          at: iso,
          date: today,
          productId,
          batchId: null,
          qty: removed,
          reason: 'count',
          sample: false,
        };
        next.waste.push(waste);
        shortages.push(waste);
      }
    } else {
      const latest = sortBatchesFefo(batches)
        .reverse()
        .find((batch) => batch.qtyRemaining > 0);
      if (latest) {
        latest.qtyRemaining = roundQty(latest.qtyRemaining + diff);
        surpluses.push({ productId, qty: diff });
      }
    }

    syncSoldOutToday(next, productId, today);
  }

  // A trader may count only what is on the shelf. Any product with no stock and no count today
  // still needs its sold-out mark refreshed.
  for (const product of next.products) {
    syncSoldOutToday(next, product.id, today);
  }

  return { state: next, shortages, surpluses };
}

/** Money saved counts only discount or bundle units that were actually sold. */
export function sumMoneySaved(sales: Sale[], date?: DateKey): number {
  let total = 0;
  for (const sale of sales) {
    if (date && sale.date !== date) continue;
    for (const line of sale.lines) {
      if (line.offerKind === 'discount' || line.offerKind === 'bundle') total += line.moneySaved;
    }
  }
  return roundMoney(total);
}

export function sumSalesTotal(sales: Sale[], date?: DateKey): number {
  let total = 0;
  for (const sale of sales) {
    if (date && sale.date !== date) continue;
    total += sale.total;
  }
  return roundMoney(total);
}

export function sumDiscountedUnits(sales: Sale[], date?: DateKey): number {
  let units = 0;
  for (const sale of sales) {
    if (date && sale.date !== date) continue;
    for (const line of sale.lines) {
      if (line.offerKind === 'discount' || line.offerKind === 'bundle') units += line.qty;
    }
  }
  return roundQty(units);
}

export type SuggestedActionType =
  | 'check'
  | 'dispose'
  | 'discount'
  | 'bundle'
  | 'nearby'
  | 'move_front'
  | 'donate'
  | 'none';

export interface SuggestedAction {
  type: SuggestedActionType;
  percent?: number;
  minQty?: number;
  price?: number;
  belowCost?: boolean;
}

function priced(batch: Batch, type: 'discount' | 'bundle', percent: number, minQty: number): SuggestedAction {
  const price = priceAtDiscount(batch.sellingPrice, percent);
  return { type, percent, price, minQty, belowCost: price < batch.unitCost };
}

/**
 * Pick one next action for an at-risk batch.
 * Safety comes first: blocked stock is only ever disposed of. A missing or spoiled check blocks
 * discount and donation suggestions. Otherwise the action follows the expiry ladder:
 *   4+ selling days: move to front (small surplus) or offer to a nearby buyer (large surplus)
 *   3 days left: 10% discount
 *   2 days left: bundle 2+ at 25% off for 5+ units at risk, otherwise 20% discount
 *   1 day left: 30% discount, then donate if at least 60% of the batch is still at risk
 *   best-before passed: 50% discount, then donate
 * Once the suggested offer is live, the next step is a nearby buyer (or donation near the end).
 */
export function getSuggestedAction(risk: BatchRisk, today: DateKey): SuggestedAction {
  const { batch, daysLeft } = risk;

  if (risk.blocked) return { type: 'dispose' };
  if (risk.atRiskQty <= 0) return { type: 'none' };
  if (batch.condition !== 'good') return { type: 'check' };

  const offer = batch.offer;
  const ratio = risk.atRiskQty / batch.qtyRemaining;

  if (daysLeft <= 0) {
    if (!offer || offer.percent < 50) return priced(batch, 'discount', 50, 1);
    return { type: 'donate' };
  }

  if (daysLeft === 1) {
    if (!offer || offer.percent < 30) return priced(batch, 'discount', 30, 1);
    if (ratio >= 0.6) return { type: 'donate' };
    return { type: 'nearby' };
  }

  if (daysLeft === 2) {
    if (risk.atRiskQty >= 5) {
      if (!offer || offer.kind !== 'bundle' || offer.percent < 25) return priced(batch, 'bundle', 25, 2);
      return { type: 'nearby' };
    }
    if (!offer || offer.percent < 20) return priced(batch, 'discount', 20, 1);
    return { type: 'nearby' };
  }

  if (daysLeft === 3) {
    if (!offer || offer.percent < 10) return priced(batch, 'discount', 10, 1);
    return { type: 'nearby' };
  }

  if (ratio >= 0.5) return { type: 'nearby' };
  const movedToday =
    batch.movedToFrontAt !== null && toDateKey(new Date(batch.movedToFrontAt)) === today;
  if (!movedToday) return { type: 'move_front' };
  return { type: 'nearby' };
}

/** The next suggested step when the trader wants to change an existing offer manually. */
export function nextDiscountPercent(daysLeft: number): number {
  return discountPercentFor(daysLeft);
}

export function nextBundlePercent(daysLeft: number): number {
  return bundlePercentFor(daysLeft);
}

export type { BatchRisk } from './forecast';
export { getDaysLeft, isExpiredUseBy, isPastBestBefore };
