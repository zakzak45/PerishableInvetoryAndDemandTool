import { addDaysKey } from './dates';
import { STATE_VERSION, type AppState, type Batch, type DateKey, type Product, type Sale, type SaleLine } from './types';

export const TEST_TODAY: DateKey = '2026-12-28';

export function testNow(key: DateKey = TEST_TODAY): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function day(offset: number): DateKey {
  return addDaysKey(TEST_TODAY, offset);
}

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: 'Apples',
    unit: 'kg',
    emoji: '🍎',
    estimatedDailySales: 4,
    historyStartDate: day(-7),
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function makeBatch(overrides: Partial<Batch> = {}): Batch {
  const dateReceived = overrides.dateReceived ?? day(-2);
  const expiryDate = overrides.expiryDate ?? day(2);
  return {
    id: 'b1',
    productId: 'p1',
    qtyReceived: overrides.qtyRemaining ?? 10,
    qtyRemaining: 10,
    unit: 'kg',
    unitCost: 10,
    sellingPrice: 20,
    dateReceived,
    dateType: 'best_before',
    expiryDate,
    expirySource: 'printed',
    condition: 'good',
    offer: null,
    movedToFrontAt: null,
    createdAt: `${dateReceived}T10:00:00.000Z`,
    ...overrides,
  };
}

export function makeSale(offset: number, productId: string, qty: number, id = `s${offset}-${productId}-${qty}`): Sale {
  const date = day(offset);
  const line: SaleLine = {
    batchId: null,
    productId,
    qty,
    normalPrice: 20,
    paidPrice: 20,
    offerKind: null,
    offerPercent: 0,
    moneySaved: 0,
  };
  return {
    id,
    at: `${date}T10:00:00.000Z`,
    date,
    lines: [line],
    total: qty * 20,
  };
}

export function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    version: STATE_VERSION,
    seeded: true,
    products: [],
    batches: [],
    sales: [],
    waste: [],
    donations: [],
    soldOutDays: {},
    ...overrides,
  };
}

/** A product with a 6-unit daily average over the last 7 days: 6 every day except one zero-sale day and one sold-out day. */
export function sixPerDaySetup(productOverrides: Partial<Product> = {}): AppState {
  const product = makeProduct({ ...productOverrides });
  const sales = [
    makeSale(-7, product.id, 7),
    makeSale(-6, product.id, 7),
    makeSale(-5, product.id, 7),
    makeSale(-4, product.id, 0),
    makeSale(-3, product.id, 7),
    makeSale(-2, product.id, 7),
    makeSale(-1, product.id, 7),
  ];
  return makeState({ products: [product], sales, soldOutDays: {} });
}
