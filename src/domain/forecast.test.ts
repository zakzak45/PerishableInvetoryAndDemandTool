import { describe, expect, it } from 'vitest';
import { evaluateStock, getDailyRate, getProductStock, isSellableStock } from './forecast';
import {
  TEST_TODAY,
  day,
  makeBatch,
  makeProduct,
  makeSale,
  makeState,
  testNow,
} from './testFactories';

describe('getDailyRate — 7-day sales average', () => {
  it('counts zero-sale days, excludes sold-out days, and ignores today and older days', () => {
    const product = makeProduct();
    const sales = [
      makeSale(-8, product.id, 99), // older than the 7-day window
      makeSale(-7, product.id, 8),
      makeSale(-6, product.id, 7),
      // day -5 is a zero-sale day: no sale record
      makeSale(-4, product.id, 8), // sold-out day: excluded
      makeSale(-3, product.id, 8),
      makeSale(-2, product.id, 7),
      makeSale(-1, product.id, 6),
      makeSale(0, product.id, 50), // today is not part of the average
    ];
    const state = makeState({
      products: [product],
      sales,
      soldOutDays: { [product.id]: [day(-4)] },
      batches: [makeBatch({ qtyRemaining: 30, expiryDate: day(2), unitCost: 12 })],
    });

    const info = getDailyRate(product, state.sales, state.soldOutDays, TEST_TODAY);
    expect(info.historyDays).toBe(6);
    expect(info.zeroSaleDays).toBe(1);
    expect(info.skippedSoldOutDays).toBe(1);
    expect(info.soldQty).toBe(36);
    expect(info.dailyRate).toBe(6);
    expect(info.source).toBe('sales');

    const { risks } = evaluateStock(state, TEST_TODAY);
    expect(risks).toHaveLength(1);
    expect(risks[0].daysLeft).toBe(3);
    expect(risks[0].atRiskQty).toBe(12);
    expect(risks[0].atRiskMoney).toBe(144);
  });

  it('does not count days before the product was first tracked', () => {
    const product = makeProduct({ historyStartDate: day(-5) });
    const sales = [makeSale(-7, product.id, 100), makeSale(-6, product.id, 100), makeSale(-5, product.id, 3), makeSale(-4, product.id, 3)];
    const info = getDailyRate(product, sales, {}, TEST_TODAY);
    // Eligible days: -5, -4, -3, -2, -1. Days -3, -2 and -1 had no sales and count as zero days.
    expect(info.historyDays).toBe(5);
    expect(info.zeroSaleDays).toBe(3);
    expect(info.soldQty).toBe(6);
    expect(info.dailyRate).toBeCloseTo(6 / 5);
    expect(info.source).toBe('sales');
  });

  it('uses a zero rate when there are 3+ genuine sales days and none had sales', () => {
    const product = makeProduct();
    const info = getDailyRate(product, [], {}, TEST_TODAY);
    expect(info.source).toBe('sales');
    expect(info.historyDays).toBe(7);
    expect(info.zeroSaleDays).toBe(7);
    expect(info.dailyRate).toBe(0);
  });
});

describe('getDailyRate — estimate with under 3 days of history', () => {
  it('uses the trader estimate with 0, 1 or 2 days of history and labels it Estimate', () => {
    const noHistory = makeProduct({ historyStartDate: TEST_TODAY, estimatedDailySales: 4 });
    const info0 = getDailyRate(noHistory, [], {}, TEST_TODAY);
    expect(info0).toMatchObject({ source: 'estimate', historyDays: 0, dailyRate: 4 });

    const oneDay = makeProduct({ historyStartDate: day(-1), estimatedDailySales: 4 });
    const info1 = getDailyRate(oneDay, [makeSale(-1, oneDay.id, 20)], {}, TEST_TODAY);
    expect(info1).toMatchObject({ source: 'estimate', historyDays: 1, dailyRate: 4 });

    const twoDays = makeProduct({ historyStartDate: day(-2), estimatedDailySales: 4 });
    const info2 = getDailyRate(twoDays, [makeSale(-2, twoDays.id, 20), makeSale(-1, twoDays.id, 20)], {}, TEST_TODAY);
    expect(info2).toMatchObject({ source: 'estimate', historyDays: 2, dailyRate: 4 });
  });

  it('switches to real sales on the third day of history', () => {
    const product = makeProduct({ historyStartDate: day(-3), estimatedDailySales: 99 });
    const sales = [makeSale(-3, product.id, 2), makeSale(-2, product.id, 2), makeSale(-1, product.id, 2)];
    const info = getDailyRate(product, sales, {}, TEST_TODAY);
    expect(info.source).toBe('sales');
    expect(info.historyDays).toBe(3);
    expect(info.dailyRate).toBe(2);
  });

  it('uses the estimate to calculate risk when history is short', () => {
    const product = makeProduct({ historyStartDate: day(-2), estimatedDailySales: 4 });
    const state = makeState({
      products: [product],
      batches: [makeBatch({ qtyRemaining: 20, expiryDate: day(2), unitCost: 10 })],
    });
    const { risks } = evaluateStock(state, TEST_TODAY);
    expect(risks[0].rateSource).toBe('estimate');
    expect(risks[0].atRiskQty).toBe(8); // 20 - (4 × 3 days)
    expect(risks[0].atRiskMoney).toBe(80);
  });
});

describe('expired stock and safety', () => {
  it('treats an expired use-by batch as fully at risk, blocks it from supply, and excludes it from later batches', () => {
    // History starts 3 days ago, so the 9 L sold in 3 days gives a real average of 3 L a day.
    const product = makeProduct({ historyStartDate: day(-3) });
    const state = makeState({
      products: [product],
      sales: [makeSale(-3, product.id, 3), makeSale(-2, product.id, 3), makeSale(-1, product.id, 3)],
      batches: [
        makeBatch({
          id: 'expired',
          qtyRemaining: 6,
          unitCost: 15,
          sellingPrice: 24,
          dateType: 'use_by',
          expiryDate: day(-1),
          condition: 'good',
        }),
        makeBatch({ id: 'fresh', qtyRemaining: 8, unitCost: 15, sellingPrice: 24, dateType: 'use_by', expiryDate: day(1) }),
      ],
    });

    const { risks, totals } = evaluateStock(state, TEST_TODAY);
    const expired = risks.find((risk) => risk.batch.id === 'expired')!;
    const fresh = risks.find((risk) => risk.batch.id === 'fresh')!;

    expect(expired.blocked).toBe(true);
    expect(expired.expiredUseBy).toBe(true);
    expect(expired.daysLeft).toBe(0);
    expect(expired.atRiskQty).toBe(6);
    expect(expired.atRiskMoney).toBe(90);
    expect(expired.status).toBe('act');

    // Fresh batch: 8 L - (3/day × 2 days) = 2 at risk. The 6 expired litres are not sellable supply.
    expect(fresh.blocked).toBe(false);
    expect(fresh.cumulativeQty).toBe(8);
    expect(fresh.atRiskQty).toBe(2);
    expect(fresh.earlierAtRisk).toBe(0);
    expect(fresh.atRiskMoney).toBe(30);
    expect(fresh.status).toBe('act');

    expect(totals.moneyAtRisk).toBe(120);
    expect(totals.actCount).toBe(2);
    expect(isSellableStock(state.batches[0], TEST_TODAY)).toBe(false);
    expect(isSellableStock(state.batches[1], TEST_TODAY)).toBe(true);
  });

  it('does not treat a passed best-before date as a safety block', () => {
    const product = makeProduct();
    const state = makeState({
      products: [product],
      sales: [makeSale(-3, product.id, 4), makeSale(-2, product.id, 4), makeSale(-1, product.id, 4)],
      batches: [
        makeBatch({ id: 'bb-passed', qtyRemaining: 10, expiryDate: day(-1), dateType: 'best_before', condition: 'good' }),
      ],
    });
    const { risks } = evaluateStock(state, TEST_TODAY);
    expect(risks[0].blocked).toBe(false);
    expect(risks[0].pastBestBefore).toBe(true);
    expect(risks[0].daysLeft).toBe(0);
    expect(risks[0].atRiskQty).toBe(10);
    expect(risks[0].status).toBe('act');

    // Past best-before still needs a visual check before it can be sold.
    expect(isSellableStock(state.batches[0], TEST_TODAY)).toBe(true);
    const unchecked = makeState({ ...state, batches: [{ ...state.batches[0], condition: 'unchecked' }] });
    expect(isSellableStock(unchecked.batches[0], TEST_TODAY)).toBe(false);
  });

  it('treats spoiled stock as fully at risk and blocked, even when the date has not passed', () => {
    const product = makeProduct({ historyStartDate: day(-3) });
    const state = makeState({
      products: [product],
      sales: [makeSale(-3, product.id, 3), makeSale(-2, product.id, 3), makeSale(-1, product.id, 3)],
      batches: [
        makeBatch({ id: 'spoiled', qtyRemaining: 5, expiryDate: day(4), condition: 'spoiled' }),
        makeBatch({ id: 'good', qtyRemaining: 6, expiryDate: day(1), condition: 'good' }),
      ],
    });
    const { risks } = evaluateStock(state, TEST_TODAY);
    const spoiled = risks.find((risk) => risk.batch.id === 'spoiled')!;
    const good = risks.find((risk) => risk.batch.id === 'good')!;

    expect(spoiled.blocked).toBe(true);
    expect(spoiled.atRiskQty).toBe(5);
    expect(spoiled.atRiskMoney).toBe(50);
    expect(spoiled.status).toBe('act');
    // The good batch is judged on its own sellable supply (6 - 3 × 2 = 0), not on spoiled stock.
    expect(good.atRiskQty).toBe(0);
    expect(good.status).toBe('ok');
    expect(isSellableStock(state.batches[0], TEST_TODAY)).toBe(false);
  });
});

describe('several batches of one product', () => {
  const setup = () => {
    const product = makeProduct();
    const state = makeState({
      products: [product],
      sales: [
        makeSale(-7, product.id, 7),
        makeSale(-6, product.id, 7),
        makeSale(-5, product.id, 7),
        makeSale(-4, product.id, 0),
        makeSale(-3, product.id, 7),
        makeSale(-2, product.id, 7),
        makeSale(-1, product.id, 7),
      ],
      batches: [
        // Deliberately out of order in the array. The forecast must process them by expiry.
        makeBatch({ id: 'b3', qtyRemaining: 10, expiryDate: day(5), unitCost: 10, sellingPrice: 18 }),
        makeBatch({ id: 'b2', qtyRemaining: 12, expiryDate: day(1), unitCost: 10, sellingPrice: 18 }),
        makeBatch({ id: 'b1', qtyRemaining: 10, expiryDate: day(0), unitCost: 9, sellingPrice: 18 }),
      ],
    });
    return { product, state };
  };

  it('processes batches first-expiry first-out and subtracts earlier_at_risk', () => {
    const { state } = setup();
    const { risks, totals } = evaluateStock(state, TEST_TODAY);
    const byId = Object.fromEntries(risks.map((risk) => [risk.batch.id, risk]));

    // Daily rate = 42 / 7 = 6.
    expect(byId.b1.daysLeft).toBe(1);
    expect(byId.b1.cumulativeQty).toBe(10);
    expect(byId.b1.earlierAtRisk).toBe(0);
    expect(byId.b1.atRiskQty).toBe(4); // 10 - 6 × 1
    expect(byId.b1.atRiskMoney).toBe(36);
    expect(byId.b1.status).toBe('act');

    expect(byId.b2.daysLeft).toBe(2);
    expect(byId.b2.cumulativeQty).toBe(22);
    expect(byId.b2.earlierAtRisk).toBe(4);
    expect(byId.b2.atRiskQty).toBe(6); // 22 - 6 × 2 - 4
    expect(byId.b2.atRiskMoney).toBe(60);
    expect(byId.b2.status).toBe('act');

    expect(byId.b3.daysLeft).toBe(6);
    expect(byId.b3.cumulativeQty).toBe(32);
    expect(byId.b3.earlierAtRisk).toBe(10);
    expect(byId.b3.atRiskQty).toBe(0); // 32 - 6 × 6 - 10 -> clamped at 0
    expect(byId.b3.atRiskMoney).toBe(0);
    expect(byId.b3.status).toBe('ok');

    expect(totals.moneyAtRisk).toBe(96);
    expect(totals.atRiskBatchCount).toBe(2);
    expect(totals.actCount).toBe(2);
    expect(totals.okCount).toBe(1);
  });

  it('sorts the Today list by money at risk, highest first, with OK batches last', () => {
    const { state } = setup();
    const { risks } = evaluateStock(state, TEST_TODAY);
    expect(risks.map((risk) => risk.batch.id)).toEqual(['b2', 'b1', 'b3']);
    expect(risks.map((risk) => risk.atRiskMoney)).toEqual([60, 36, 0]);
  });

  it('reports sellable, blocked and needs-check stock separately', () => {
    const product = makeProduct();
    const state = makeState({
      products: [product],
      batches: [
        makeBatch({ id: 'fresh', qtyRemaining: 8, expiryDate: day(3), condition: 'unchecked' }),
        makeBatch({ id: 'use-by-passed', qtyRemaining: 2, expiryDate: day(-1), dateType: 'use_by', condition: 'good' }),
        makeBatch({ id: 'spoiled', qtyRemaining: 1, expiryDate: day(4), condition: 'spoiled' }),
        makeBatch({ id: 'bb-passed-unchecked', qtyRemaining: 4, expiryDate: day(-1), condition: 'unchecked' }),
        makeBatch({ id: 'bb-passed-good', qtyRemaining: 3, expiryDate: day(-1), condition: 'good' }),
      ],
    });
    expect(getProductStock(state, product.id, TEST_TODAY)).toEqual({
      physicalQty: 18,
      sellableQty: 11,
      blockedQty: 3,
      needsCheckQty: 4,
    });
  });
});

describe('sample forecast sanity', () => {
  it('produces the risk numbers described in the sample data notes', async () => {
    const { createSampleState } = await import('./sample');
    const { sumMoneySaved } = await import('./actions');
    const state = createSampleState(testNow());
    const { risks, totals } = evaluateStock(state, TEST_TODAY);
    const byId = Object.fromEntries(risks.map((risk) => [risk.batch.id, risk]));

    expect(byId['b-sample-tomatoes'].atRiskQty).toBe(12);
    expect(byId['b-sample-tomatoes'].atRiskMoney).toBe(144);
    expect(byId['b-sample-tomatoes'].status).toBe('watch');

    expect(byId['b-sample-milk-expired'].atRiskMoney).toBe(90);
    expect(byId['b-sample-milk-expired'].blocked).toBe(true);
    expect(byId['b-sample-milk-expired'].status).toBe('act');

    expect(byId['b-sample-bread-2'].atRiskQty).toBe(6);
    expect(byId['b-sample-bread-1'].atRiskQty).toBe(4);
    expect(byId['b-sample-spinach'].atRiskQty).toBe(9);
    expect(byId['b-sample-milk-1'].atRiskQty).toBe(2);
    expect(byId['b-sample-milk-2'].atRiskQty).toBe(0);

    expect(totals.moneyAtRisk).toBe(414);
    expect(risks.map((risk) => risk.batch.id)).toEqual([
      'b-sample-tomatoes',
      'b-sample-milk-expired',
      'b-sample-bread-2',
      'b-sample-spinach',
      'b-sample-bread-1',
      'b-sample-milk-1',
      'b-sample-milk-2',
    ]);
    expect(sumMoneySaved(state.sales)).toBe(15.2);

    // Sample history is real history for every product, not estimates.
    expect(risks.every((risk) => risk.rateSource === 'sales')).toBe(true);
  });
});
