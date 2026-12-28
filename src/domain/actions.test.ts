import { describe, expect, it } from 'vitest';
import {
  addBatch,
  applyCondition,
  applyOffer,
  disposeBatch,
  getSuggestedAction,
  markMovedToFront,
  reconcileEndOfDay,
  recordDonation,
  recordSale,
  recordWaste,
  sumMoneySaved,
  validateAddBatchInput,
  type AddBatchInput,
} from './actions';
import { evaluateStock, type BatchRisk } from './forecast';
import { discountPercentFor, priceAtDiscount } from './money';
import {
  TEST_TODAY,
  day,
  makeBatch,
  makeProduct,
  makeSale,
  makeState,
  testNow,
} from './testFactories';

/** Build the small part of a BatchRisk that getSuggestedAction needs. */
function riskFor(batch: ReturnType<typeof makeBatch>, atRiskQty: number, daysLeft: number): BatchRisk {
  const blocked =
    batch.condition === 'spoiled' || (batch.dateType === 'use_by' && batch.expiryDate < TEST_TODAY);
  return {
    batch,
    atRiskQty,
    daysLeft,
    blocked,
  } as unknown as BatchRisk;
}

function oneBatchState(batch: ReturnType<typeof makeBatch>, productOverrides = {}) {
  const product = makeProduct({ id: batch.productId, ...productOverrides });
  return makeState({ products: [product], batches: [batch] });
}

describe('recordSale — first-expiry, first-out', () => {
  it('depletes the earliest expiry first and then the next batch', () => {
    const product = makeProduct({ id: 'p1' });
    const state = makeState({
      products: [product],
      batches: [
        makeBatch({ id: 'late', productId: 'p1', qtyRemaining: 10, expiryDate: day(5), dateReceived: day(-1) }),
        makeBatch({ id: 'early', productId: 'p1', qtyRemaining: 10, expiryDate: day(1), dateReceived: day(-3) }),
      ],
    });

    const first = recordSale(state, 'p1', 5, testNow());
    expect(first.error).toBeUndefined();
    expect(first.sale!.lines).toHaveLength(1);
    expect(first.sale!.lines[0]).toMatchObject({ batchId: 'early', qty: 5, paidPrice: 20, offerKind: null, moneySaved: 0 });
    expect(first.sale!.total).toBe(100);
    expect(first.state.batches.find((batch) => batch.id === 'early')!.qtyRemaining).toBe(5);
    expect(first.state.batches.find((batch) => batch.id === 'late')!.qtyRemaining).toBe(10);

    const second = recordSale(first.state, 'p1', 8, testNow());
    expect(second.sale!.lines.map((line) => [line.batchId, line.qty])).toEqual([
      ['early', 5],
      ['late', 3],
    ]);
    expect(second.sale!.total).toBe(160);
    expect(second.state.batches.find((batch) => batch.id === 'early')!.qtyRemaining).toBe(0);
    expect(second.state.batches.find((batch) => batch.id === 'late')!.qtyRemaining).toBe(7);
  });

  it('uses date received as the tie-breaker when two batches expire on the same day', () => {
    const product = makeProduct({ id: 'p1' });
    const state = makeState({
      products: [product],
      batches: [
        makeBatch({ id: 'newer', productId: 'p1', qtyRemaining: 5, expiryDate: day(2), dateReceived: day(-1) }),
        makeBatch({ id: 'older', productId: 'p1', qtyRemaining: 5, expiryDate: day(2), dateReceived: day(-3) }),
      ],
    });
    const result = recordSale(state, 'p1', 1, testNow());
    expect(result.sale!.lines[0].batchId).toBe('older');
  });

  it('refuses a sale larger than sellable stock and leaves the state unchanged', () => {
    const state = oneBatchState(makeBatch({ id: 'a', qtyRemaining: 2 }));
    const result = recordSale(state, 'p1', 3, testNow());
    expect(result.error).toBe('insufficient_stock');
    expect(result.sale).toBeNull();
    expect(result.state).toBe(state);
    expect(state.batches[0].qtyRemaining).toBe(2);
  });

  it('skips expired use-by, spoiled and unchecked past best-before stock', () => {
    const state = makeState({
      products: [makeProduct({ id: 'p1' })],
      batches: [
        makeBatch({ id: 'use-by-passed', productId: 'p1', qtyRemaining: 5, expiryDate: day(-1), dateType: 'use_by', condition: 'good' }),
        makeBatch({ id: 'spoiled', productId: 'p1', qtyRemaining: 5, expiryDate: day(0), condition: 'spoiled' }),
        makeBatch({ id: 'bb-unchecked', productId: 'p1', qtyRemaining: 5, expiryDate: day(-1), dateType: 'best_before', condition: 'unchecked' }),
        makeBatch({ id: 'fresh', productId: 'p1', qtyRemaining: 5, expiryDate: day(3), condition: 'unchecked' }),
      ],
    });

    const result = recordSale(state, 'p1', 2, testNow());
    expect(result.sale!.lines).toHaveLength(1);
    expect(result.sale!.lines[0].batchId).toBe('fresh');

    // After a good check, a passed best-before batch is sellable and comes before fresher stock.
    const checked = applyCondition(result.state, 'bb-unchecked', 'good', testNow());
    const afterCheck = recordSale(checked, 'p1', 1, testNow());
    expect(afterCheck.sale!.lines[0].batchId).toBe('bb-unchecked');

    // Unsafe batches still have all their stock.
    const afterTwoSales = afterCheck.state;
    expect(afterTwoSales.batches.find((batch) => batch.id === 'use-by-passed')!.qtyRemaining).toBe(5);
    expect(afterTwoSales.batches.find((batch) => batch.id === 'spoiled')!.qtyRemaining).toBe(5);
  });

  it('marks a product sold out for today when the last sellable unit is sold', () => {
    const state = oneBatchState(makeBatch({ id: 'a', qtyRemaining: 2 }));
    const result = recordSale(state, 'p1', 2, testNow());
    expect(result.state.soldOutDays.p1).toEqual([TEST_TODAY]);
  });
});

describe('discount ladder, offers and the below-cost warning', () => {
  it('steps discounts up as expiry nears', () => {
    expect([discountPercentFor(5), discountPercentFor(3), discountPercentFor(2), discountPercentFor(1), discountPercentFor(0)]).toEqual([
      10, 10, 20, 30, 50,
    ]);
    expect(priceAtDiscount(22, 10)).toBe(19.8);
    expect(priceAtDiscount(22, 50)).toBe(11);
  });

  it('applies a discount, records the new price, and flags a price below cost', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 10, sellingPrice: 10, unitCost: 9, condition: 'good' });
    const result = applyOffer(oneBatchState(batch), 'a', 'discount', 20, testNow());
    expect(result.offer).toMatchObject({ kind: 'discount', percent: 20, price: 8, minQty: 1 });
    expect(result.belowCost).toBe(true);
    expect(result.state.batches[0].offer!.price).toBe(8);

    const safe = applyOffer(oneBatchState(batch), 'a', 'discount', 10, testNow());
    expect(safe.offer.price).toBe(9);
    expect(safe.belowCost).toBe(false);
  });

  it('requires a good visual check and safe stock before an offer can be applied', () => {
    const unchecked = makeBatch({ id: 'a', condition: 'unchecked' });
    expect(() => applyOffer(oneBatchState(unchecked), 'a', 'discount', 10, testNow())).toThrow('condition_check_required');

    const spoiled = makeBatch({ id: 'a', condition: 'spoiled' });
    expect(() => applyOffer(oneBatchState(spoiled), 'a', 'discount', 10, testNow())).toThrow('not_safe_to_sell');

    const expiredUseBy = makeBatch({ id: 'a', condition: 'good', dateType: 'use_by', expiryDate: day(-1) });
    expect(() => applyOffer(oneBatchState(expiredUseBy), 'a', 'discount', 10, testNow())).toThrow('not_safe_to_sell');

    const passedBestBefore = makeBatch({ id: 'a', condition: 'good', dateType: 'best_before', expiryDate: day(-1) });
    expect(applyOffer(oneBatchState(passedBestBefore), 'a', 'discount', 50, testNow()).offer.price).toBe(10);
  });

  it('blocks every offer for expired use-by or spoiled stock, even when a discount was applied earlier', () => {
    const batch = makeBatch({ id: 'a', condition: 'good', expiryDate: day(1), sellingPrice: 20, unitCost: 10 });
    const offered = applyOffer(oneBatchState(batch), 'a', 'discount', 20, testNow()).state;
    const spoiled = applyCondition(offered, 'a', 'spoiled', testNow());
    expect(spoiled.batches[0].offer).toBeNull();
    const sale = recordSale(spoiled, 'p1', 1, testNow());
    expect(sale.error).toBe('insufficient_stock');
  });
});

describe('getSuggestedAction — one safe next step', () => {
  const base = makeBatch({ id: 'a', qtyRemaining: 12, sellingPrice: 18, unitCost: 9, expiryDate: day(1) });

  it('asks for a condition check before any discount or donation is suggested', () => {
    const unchecked = { ...base, condition: 'unchecked' as const };
    expect(getSuggestedAction(riskFor(unchecked, 6, 3), TEST_TODAY)).toEqual({ type: 'check' });
    // Even on the last day, an unchecked batch gets no discount or donation suggestion.
    expect(getSuggestedAction(riskFor(unchecked, 6, 1), TEST_TODAY)).toEqual({ type: 'check' });
  });

  it('suggests disposal only for spoiled, expired use-by or otherwise blocked stock', () => {
    const spoiled = { ...base, condition: 'spoiled' as const };
    expect(getSuggestedAction(riskFor(spoiled, 12, 5), TEST_TODAY)).toEqual({ type: 'dispose' });

    const expiredUseBy = { ...base, dateType: 'use_by' as const, expiryDate: day(-1), condition: 'good' as const };
    expect(getSuggestedAction(riskFor(expiredUseBy, 12, 0), TEST_TODAY)).toEqual({ type: 'dispose' });
  });

  it('offers no action when nothing is at risk', () => {
    expect(getSuggestedAction(riskFor(base, 0, 2), TEST_TODAY)).toEqual({ type: 'none' });
  });

  it('suggests a 10% discount with 3 selling days left, then a nearby buyer once it is live', () => {
    const action = getSuggestedAction(riskFor(base, 6, 3), TEST_TODAY);
    expect(action).toMatchObject({ type: 'discount', percent: 10, price: 16.2, belowCost: false });
    const live = { ...base, offer: { kind: 'discount' as const, percent: 10, price: 16.2, minQty: 1, appliedAt: testNow().toISOString() } };
    expect(getSuggestedAction(riskFor(live, 6, 3), TEST_TODAY)).toEqual({ type: 'nearby' });
  });

  it('suggests a 2+ bundle at 25% off for 5+ units at risk with 2 days left', () => {
    const action = getSuggestedAction(riskFor(base, 6, 2), TEST_TODAY);
    expect(action).toMatchObject({ type: 'bundle', percent: 25, minQty: 2, price: 13.5, belowCost: false });
    const live = { ...base, offer: { kind: 'bundle' as const, percent: 25, price: 13.5, minQty: 2, appliedAt: testNow().toISOString() } };
    expect(getSuggestedAction(riskFor(live, 6, 2), TEST_TODAY)).toEqual({ type: 'nearby' });
  });

  it('suggests a 20% discount for a smaller surplus with 2 days left', () => {
    expect(getSuggestedAction(riskFor(base, 4, 2), TEST_TODAY)).toMatchObject({ type: 'discount', percent: 20, price: 14.4 });
  });

  it('moves from a 30% discount to donation or a nearby buyer on the last selling day', () => {
    expect(getSuggestedAction(riskFor(base, 8, 1), TEST_TODAY)).toMatchObject({ type: 'discount', percent: 30, price: 12.6 });
    expect(getSuggestedAction(riskFor(base, 6, 1), TEST_TODAY)).toMatchObject({ type: 'discount', percent: 30 });

    const live30 = { ...base, offer: { kind: 'discount' as const, percent: 30, price: 12.6, minQty: 1, appliedAt: testNow().toISOString() } };
    // 8 of 12 = 67% at risk: after the 30% discount the next step is donation.
    expect(getSuggestedAction(riskFor(live30, 8, 1), TEST_TODAY)).toEqual({ type: 'donate' });
    // 6 of 12 = 50% at risk: try a nearby buyer instead.
    expect(getSuggestedAction(riskFor(live30, 6, 1), TEST_TODAY)).toEqual({ type: 'nearby' });
  });

  it('treats a passed best-before date differently: 50% off, then donate, never dispose', () => {
    const passed = { ...base, dateType: 'best_before' as const, expiryDate: day(-1), condition: 'good' as const };
    expect(getSuggestedAction(riskFor(passed, 12, 0), TEST_TODAY)).toMatchObject({ type: 'discount', percent: 50, price: 9 });
    const live50 = { ...passed, offer: { kind: 'discount' as const, percent: 50, price: 9, minQty: 1, appliedAt: testNow().toISOString() } };
    expect(getSuggestedAction(riskFor(live50, 12, 0), TEST_TODAY)).toEqual({ type: 'donate' });
  });

  it('with 4+ selling days left: move to front for a small surplus, nearby buyer for a large one', () => {
    expect(getSuggestedAction(riskFor(base, 3, 5), TEST_TODAY)).toEqual({ type: 'move_front' });
    expect(getSuggestedAction(riskFor(base, 6, 5), TEST_TODAY)).toEqual({ type: 'nearby' });

    const moved = { ...base, movedToFrontAt: testNow().toISOString() };
    expect(getSuggestedAction(riskFor(moved, 3, 5), TEST_TODAY)).toEqual({ type: 'nearby' });
  });

  it('can suggest a below-cost discount, with the warning flag set', () => {
    const lowMargin = { ...base, sellingPrice: 10, unitCost: 9 };
    // 4 of 12 at risk is below the 5-unit bundle threshold, so the suggestion is a 20% discount.
    const action = getSuggestedAction(riskFor(lowMargin, 4, 2), TEST_TODAY);
    expect(action).toMatchObject({ type: 'discount', percent: 20, price: 8, belowCost: true });
  });

  it('uses the live batch risk from the forecast for the sample tomato batch', async () => {
    const { createSampleState } = await import('./sample');
    const state = createSampleState(testNow());
    const risk = evaluateStock(state, TEST_TODAY).risks.find((item) => item.batch.id === 'b-sample-tomatoes')!;
    expect(getSuggestedAction(risk, TEST_TODAY)).toEqual({ type: 'check' });

    const checked = applyCondition(state, risk.batch.id, 'good', testNow());
    const checkedRisk = evaluateStock(checked, TEST_TODAY).risks.find((item) => item.batch.id === 'b-sample-tomatoes')!;
    expect(getSuggestedAction(checkedRisk, TEST_TODAY)).toMatchObject({ type: 'discount', percent: 10, price: 19.8 });
  });
});

describe('money saved — only discounted units actually sold', () => {
  it('adds nothing when an offer is applied but no units are sold', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 10, sellingPrice: 20, unitCost: 10 });
    const applied = applyOffer(oneBatchState(batch), 'a', 'discount', 20, testNow());
    expect(sumMoneySaved(applied.state.sales)).toBe(0);
  });

  it('adds the discount on units sold at the offered price, and only on those units', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 10, sellingPrice: 20, unitCost: 10 });
    const applied = applyOffer(oneBatchState(batch), 'a', 'discount', 20, testNow()).state;

    const first = recordSale(applied, 'p1', 3, testNow());
    expect(first.sale!.lines[0]).toMatchObject({
      qty: 3,
      normalPrice: 20,
      paidPrice: 16,
      offerKind: 'discount',
      offerPercent: 20,
      moneySaved: 12,
    });
    expect(first.sale!.total).toBe(48);
    expect(sumMoneySaved(first.state.sales)).toBe(12);

    const second = recordSale(first.state, 'p1', 2, testNow());
    expect(second.sale!.lines[0].moneySaved).toBe(8);
    expect(sumMoneySaved(second.state.sales)).toBe(20);
    // Only 5 units were sold. The 5 units left at the offer price add nothing yet.
    expect(second.state.batches[0].qtyRemaining).toBe(5);
  });

  it('does not count normal-price units even while another batch has a live discount', () => {
    const state = makeState({
      products: [makeProduct({ id: 'p1' })],
      batches: [
        makeBatch({ id: 'full-price-first', productId: 'p1', qtyRemaining: 2, expiryDate: day(1), sellingPrice: 20, unitCost: 10 }),
        makeBatch({ id: 'discounted-later', productId: 'p1', qtyRemaining: 10, expiryDate: day(2), sellingPrice: 20, unitCost: 10 }),
      ],
    });
    const withOffer = applyOffer(state, 'discounted-later', 'discount', 20, testNow()).state;

    const normal = recordSale(withOffer, 'p1', 2, testNow());
    expect(normal.sale!.lines).toHaveLength(1);
    expect(normal.sale!.lines[0]).toMatchObject({ batchId: 'full-price-first', paidPrice: 20, offerKind: null, moneySaved: 0 });
    expect(normal.sale!.total).toBe(40);
    expect(sumMoneySaved(normal.state.sales)).toBe(0);

    const discounted = recordSale(normal.state, 'p1', 2, testNow());
    expect(discounted.sale!.lines[0]).toMatchObject({ batchId: 'discounted-later', paidPrice: 16, offerKind: 'discount', moneySaved: 8 });
    expect(sumMoneySaved(discounted.state.sales)).toBe(8);
  });

  it('applies a bundle price only when enough units are taken from that batch', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 10, sellingPrice: 20, unitCost: 10 });
    const applied = applyOffer(oneBatchState(batch), 'a', 'bundle', 25, testNow()).state;
    expect(applied.batches[0].offer).toMatchObject({ kind: 'bundle', minQty: 2, price: 15 });

    // One unit on its own does not get the bundle price.
    const single = recordSale(applied, 'p1', 1, testNow());
    expect(single.sale!.lines[0]).toMatchObject({ qty: 1, paidPrice: 20, offerKind: null, moneySaved: 0 });
    expect(single.sale!.total).toBe(20);
    expect(sumMoneySaved(single.state.sales)).toBe(0);

    const two = recordSale(single.state, 'p1', 2, testNow());
    expect(two.sale!.lines[0]).toMatchObject({ qty: 2, paidPrice: 15, offerKind: 'bundle', offerPercent: 25, moneySaved: 10 });
    expect(two.sale!.total).toBe(30);
    expect(sumMoneySaved(two.state.sales)).toBe(10);

    const three = recordSale(two.state, 'p1', 3, testNow());
    expect(three.sale!.lines[0]).toMatchObject({ qty: 3, paidPrice: 15, offerKind: 'bundle', moneySaved: 15 });
    expect(sumMoneySaved(three.state.sales)).toBe(25);
    expect(three.state.batches[0].qtyRemaining).toBe(4);
  });

  it('does not count donations or waste as money saved', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 10, sellingPrice: 20, unitCost: 10, expiryDate: day(1) });
    const donated = recordDonation(oneBatchState(batch), 'a', 5, testNow());
    expect(sumMoneySaved(donated.state.sales)).toBe(0);
    expect(donated.state.sales).toHaveLength(0);

    const wasted = recordWaste(oneBatchState(batch), 'a', 5, 'damaged', testNow());
    expect(sumMoneySaved(wasted.state.sales)).toBe(0);
    expect(wasted.state.sales).toHaveLength(0);
    expect(wasted.state.waste).toHaveLength(1);
  });
});

describe('donation and disposal safety', () => {
  it('refuses to donate expired use-by, spoiled or unchecked stock', () => {
    const useBy = oneBatchState(makeBatch({ id: 'a', condition: 'good', dateType: 'use_by', expiryDate: day(-1) }));
    expect(() => recordDonation(useBy, 'a', 1, testNow())).toThrow('not_safe_to_donate');

    const spoiled = oneBatchState(makeBatch({ id: 'a', condition: 'spoiled', expiryDate: day(3) }));
    expect(() => recordDonation(spoiled, 'a', 1, testNow())).toThrow('not_safe_to_donate');

    const unchecked = oneBatchState(makeBatch({ id: 'a', condition: 'unchecked', expiryDate: day(3) }));
    expect(() => recordDonation(unchecked, 'a', 1, testNow())).toThrow('condition_check_required');
  });

  it('records a donation of checked, safe stock and reduces the batch without a sale', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 12, condition: 'good', expiryDate: day(2) });
    const result = recordDonation(oneBatchState(batch), 'a', 5, testNow());
    expect(result.donation).toMatchObject({ batchId: 'a', productId: 'p1', qty: 5, date: TEST_TODAY });
    expect(result.state.batches[0].qtyRemaining).toBe(7);
    expect(result.state.donations).toHaveLength(1);
    expect(result.state.sales).toHaveLength(0);
    expect(result.state.waste).toHaveLength(0);
  });

  it('allows a checked, good best-before batch to be donated', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 3, condition: 'good', dateType: 'best_before', expiryDate: day(-1) });
    const result = recordDonation(oneBatchState(batch), 'a', 3, testNow());
    expect(result.state.batches[0].qtyRemaining).toBe(0);
  });

  it('disposes of the full batch as waste, removes any offer, and records no sale', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 6, unitCost: 15, condition: 'good', dateType: 'use_by', expiryDate: day(-1) });
    const withOffer = { ...batch, offer: { kind: 'discount' as const, percent: 50, price: 10, minQty: 1, appliedAt: testNow().toISOString() } };
    const result = disposeBatch(oneBatchState(withOffer), 'a', 'expired', testNow());
    expect(result.waste).toMatchObject({ batchId: 'a', productId: 'p1', qty: 6, reason: 'expired', date: TEST_TODAY });
    expect(result.state.batches[0].qtyRemaining).toBe(0);
    expect(result.state.batches[0].offer).toBeNull();
    expect(result.state.sales).toHaveLength(0);
    expect(result.state.waste).toHaveLength(1);
    expect(result.state.soldOutDays.p1).toEqual([TEST_TODAY]);
  });

  it('marks the rest of a batch spoiled when part of it is recorded as spoiled waste', () => {
    const batch = makeBatch({ id: 'a', qtyRemaining: 4, condition: 'good', expiryDate: day(3), sellingPrice: 20 });
    const withOffer = { ...batch, offer: { kind: 'discount' as const, percent: 20, price: 16, minQty: 1, appliedAt: testNow().toISOString() } };
    const result = recordWaste(oneBatchState(withOffer), 'a', 1, 'spoiled', testNow());
    expect(result.state.batches[0].qtyRemaining).toBe(3);
    expect(result.state.batches[0].condition).toBe('spoiled');
    expect(result.state.batches[0].offer).toBeNull();
    expect(recordSale(result.state, 'p1', 1, testNow()).error).toBe('insufficient_stock');
  });
});

describe('quick end-of-day count', () => {
  it('records a shortage as waste first-expiry first-out and adds a surplus to the latest-expiry batch', () => {
    const state = makeState({
      products: [makeProduct({ id: 'p1' }), makeProduct({ id: 'p2', name: 'Pears' }), makeProduct({ id: 'p3', name: 'Plums' })],
      batches: [
        makeBatch({ id: 'p1-early', productId: 'p1', qtyRemaining: 10, expiryDate: day(1) }),
        makeBatch({ id: 'p1-late', productId: 'p1', qtyRemaining: 5, expiryDate: day(5) }),
        makeBatch({ id: 'p2-only', productId: 'p2', qtyRemaining: 4, expiryDate: day(3) }),
        makeBatch({ id: 'p3-empty', productId: 'p3', qtyRemaining: 0, expiryDate: day(3) }),
      ],
      // p1 was auto-marked sold out earlier today, then restocked. The count confirms stock, so the mark must go.
      soldOutDays: { p1: [day(-2), TEST_TODAY] },
    });

    const result = reconcileEndOfDay(state, { p1: 8, p2: 5 }, testNow());
    const byId = Object.fromEntries(result.state.batches.map((batch) => [batch.id, batch]));

    // p1 expected 15, counted 8: 7 missing, taken from the earliest expiry first.
    expect(byId['p1-early'].qtyRemaining).toBe(3);
    expect(byId['p1-late'].qtyRemaining).toBe(5);
    expect(result.shortages).toHaveLength(1);
    expect(result.shortages[0]).toMatchObject({ productId: 'p1', batchId: null, qty: 7, reason: 'count', date: TEST_TODAY });
    expect(result.state.waste).toHaveLength(1);
    expect(result.state.sales).toHaveLength(0);

    // p2 expected 4, counted 5: 1 extra goes onto its latest-expiry batch.
    expect(byId['p2-only'].qtyRemaining).toBe(5);
    expect(result.surpluses).toEqual([{ productId: 'p2', qty: 1 }]);

    // Today's sold-out mark is removed because p1 still has stock. Older marks stay.
    expect(result.state.soldOutDays.p1).toEqual([day(-2)]);
    // A product with no stock is marked sold out even when it was not in the count.
    expect(result.state.soldOutDays.p3).toEqual([TEST_TODAY]);
  });

  it('records a zero count as waste and marks the product sold out today', () => {
    const state = oneBatchState(makeBatch({ id: 'a', qtyRemaining: 6, expiryDate: day(1), unitCost: 8 }));
    const result = reconcileEndOfDay(state, { p1: 0 }, testNow());
    expect(result.state.batches[0].qtyRemaining).toBe(0);
    expect(result.state.waste[0]).toMatchObject({ productId: 'p1', qty: 6, reason: 'count', batchId: null });
    expect(result.state.sales).toHaveLength(0);
    expect(result.state.soldOutDays.p1).toEqual([TEST_TODAY]);
    expect(sumMoneySaved(result.state.sales)).toBe(0);
  });

  it('leaves stock unchanged when the count matches the book', () => {
    const state = oneBatchState(makeBatch({ id: 'a', qtyRemaining: 6, expiryDate: day(1) }));
    const result = reconcileEndOfDay(state, { p1: 6 }, testNow());
    expect(result.state.batches[0].qtyRemaining).toBe(6);
    expect(result.state.waste).toHaveLength(0);
    expect(result.surpluses).toHaveLength(0);
  });
});

describe('addBatch — validation, shelf life and history', () => {
  const validNew: AddBatchInput = {
    newProduct: { name: 'Carrots', unit: 'kg', estimatedDailySales: 5, emoji: '🥕' },
    qty: 12,
    unitCost: 8,
    sellingPrice: 15,
    dateReceived: day(-2),
    dateType: 'best_before',
    expirySource: 'estimated',
    shelfLifeDays: 5,
  };

  it('computes an estimated expiry from date received and shelf life, and starts history today', () => {
    const state = makeState({ soldOutDays: {} });
    const result = addBatch(state, validNew, testNow());
    expect(result.createdProduct).toBe(true);
    expect(result.product).toMatchObject({ name: 'Carrots', unit: 'kg', estimatedDailySales: 5, historyStartDate: TEST_TODAY });
    expect(result.batch).toMatchObject({
      qtyReceived: 12,
      qtyRemaining: 12,
      expiryDate: day(3), // received -2, shelf life 5 days -> +3
      expirySource: 'estimated',
      shelfLifeDays: 5,
      condition: 'unchecked',
      offer: null,
      sellingPrice: 15,
      unitCost: 8,
    });
    expect(result.batch.createdAt).toBe(testNow().toISOString());
  });

  it('uses a printed date when supplied and keeps the date type', () => {
    const result = addBatch(
      makeState(),
      {
        ...validNew,
        newProduct: { name: 'Yoghurt', unit: 'packet', estimatedDailySales: 2 },
        dateType: 'use_by',
        expirySource: 'printed',
        printedExpiryDate: day(4),
        shelfLifeDays: undefined,
      },
      testNow(),
    );
    expect(result.batch.expiryDate).toBe(day(4));
    expect(result.batch.dateType).toBe('use_by');
    expect(result.batch.expirySource).toBe('printed');
  });

  it('rejects missing fields, duplicate names, bad dates and bad quantities', () => {
    const state = makeState({ products: [makeProduct({ id: 'p1', name: 'Apples' })] });

    const empty = validateAddBatchInput(state, {} as AddBatchInput, TEST_TODAY);
    expect(empty).toEqual(
      expect.arrayContaining(['product_name_required', 'unit_required', 'estimate_required', 'qty_invalid', 'cost_invalid', 'price_invalid', 'date_received_invalid', 'shelf_life_invalid']),
    );
    expect(validateAddBatchInput(state, { ...validNew, expirySource: 'printed' }, TEST_TODAY)).toContain('expiry_required');

    const duplicate = validateAddBatchInput(
      state,
      { ...validNew, newProduct: { ...validNew.newProduct!, name: '  apples ' } },
      TEST_TODAY,
    );
    expect(duplicate).toContain('duplicate_product');

    expect(validateAddBatchInput(state, { ...validNew, qty: 0 }, TEST_TODAY)).toContain('qty_invalid');
    expect(validateAddBatchInput(state, { ...validNew, unitCost: -1 }, TEST_TODAY)).toContain('cost_invalid');
    expect(validateAddBatchInput(state, { ...validNew, sellingPrice: 0 }, TEST_TODAY)).toContain('price_invalid');
    expect(validateAddBatchInput(state, { ...validNew, dateReceived: day(1) }, TEST_TODAY)).toContain('date_received_invalid');
    expect(validateAddBatchInput(state, { ...validNew, shelfLifeDays: 1.5 }, TEST_TODAY)).toContain('shelf_life_invalid');
    expect(validateAddBatchInput(state, { ...validNew, expirySource: 'printed', printedExpiryDate: day(-3) }, TEST_TODAY)).toContain('expiry_before_received');
    expect(validateAddBatchInput(state, { ...validNew, newProduct: { ...validNew.newProduct!, estimatedDailySales: 0 } }, TEST_TODAY)).toContain('estimate_invalid');
  });

  it('adds stock to an existing product, updates its estimate when asked, and clears today\'s sold-out mark', () => {
    const product = makeProduct({ id: 'p1', name: 'Apples', unit: 'kg', estimatedDailySales: 4, historyStartDate: TEST_TODAY });
    const state = makeState({ products: [product], soldOutDays: { p1: [day(-1), TEST_TODAY] } });
    const result = addBatch(
      state,
      {
        productId: 'p1',
        qty: 20,
        unitCost: 9,
        sellingPrice: 20,
        dateReceived: TEST_TODAY,
        dateType: 'best_before',
        expirySource: 'printed',
        printedExpiryDate: day(3),
        estimateUpdate: 6,
      },
      testNow(),
    );
    expect(result.createdProduct).toBe(false);
    expect(result.state.products).toHaveLength(1);
    expect(result.product.estimatedDailySales).toBe(6);
    expect(result.product.historyStartDate).toBe(TEST_TODAY);
    expect(result.batch.unit).toBe('kg');
    expect(result.state.soldOutDays.p1).toEqual([day(-1)]);
  });

  it('keeps a moved-to-front mark when the trader records it', () => {
    const state = oneBatchState(makeBatch({ id: 'a' }));
    const moved = markMovedToFront(state, 'a', testNow());
    expect(moved.batches[0].movedToFrontAt).toBe(testNow().toISOString());
  });
});
