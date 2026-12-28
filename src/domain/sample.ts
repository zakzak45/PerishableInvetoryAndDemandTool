import { addDaysKey, localNoonIso, toDateKey } from './dates';
import { priceAtDiscount, roundMoney, roundQty } from './money';
import { STATE_VERSION, type AppState, type Batch, type DateKey, type OfferKind, type Product, type Sale, type SaleLine } from './types';

export const EMPTY_STATE: AppState = {
  version: STATE_VERSION,
  seeded: true,
  products: [],
  batches: [],
  sales: [],
  waste: [],
  donations: [],
  soldOutDays: {},
};

export function createEmptyState(): AppState {
  return JSON.parse(JSON.stringify(EMPTY_STATE)) as AppState;
}

interface SampleSaleOptions {
  today: DateKey;
  offset: number;
  hour: number;
  id: string;
  productId: string;
  lines: Array<{ qty: number; normalPrice: number; paidPrice?: number; offerKind?: OfferKind | null; offerPercent?: number }>;
}

function sampleSale(options: SampleSaleOptions): Sale {
  const date = addDaysKey(options.today, options.offset);
  const lines: SaleLine[] = options.lines.map((line) => {
    const paidPrice = roundMoney(line.paidPrice ?? line.normalPrice);
    const offerKind = line.offerKind ?? null;
    return {
      batchId: null,
      productId: options.productId,
      qty: roundQty(line.qty),
      normalPrice: roundMoney(line.normalPrice),
      paidPrice,
      offerKind,
      offerPercent: line.offerPercent ?? 0,
      moneySaved: offerKind ? roundMoney(Math.max(0, line.normalPrice - paidPrice) * line.qty) : 0,
    };
  });
  return {
    id: options.id,
    at: localNoonIso(date, options.hour),
    date,
    lines,
    total: roundMoney(lines.reduce((sum, line) => sum + line.paidPrice * line.qty, 0)),
    sample: true,
  };
}

/**
 * Demo data for tomatoes, bread, milk and spinach. Every record is marked sample: true.
 * Dates are relative to the day the demo is loaded, so the risk warnings stay meaningful.
 *
 * Expected risk on load:
 *   Tomatoes  R144.00  Watch  30 kg, estimated sell 18 kg in 3 days, 12 kg at risk (check, then 10% off)
 *   Milk      R 90.00  Act    expired use-by batch, dispose only
 *   Bread     R 60.00  Act    newer batch, bundle 2+ at 25% off
 *   Spinach   R 54.00  Watch  move to front
 *   Bread     R 36.00  Act    older batch, 30% off
 *   Milk      R 30.00  Act    fresh batch, 20% off
 */
export function createSampleState(now: Date = new Date()): AppState {
  const today = toDateKey(now);
  const day = (offset: number): string => addDaysKey(today, offset);
  const createdAt = localNoonIso(day(-30));

  const products: Product[] = [
    {
      id: 'p-tomatoes',
      name: 'Tomatoes',
      unit: 'kg',
      emoji: '🍅',
      estimatedDailySales: 6,
      historyStartDate: day(-7),
      createdAt,
      sample: true,
    },
    {
      id: 'p-bread',
      name: 'Bread',
      unit: 'loaf',
      emoji: '🍞',
      estimatedDailySales: 6,
      historyStartDate: day(-7),
      createdAt,
      sample: true,
    },
    {
      id: 'p-milk',
      name: 'Full cream milk',
      unit: 'L',
      emoji: '🥛',
      estimatedDailySales: 3,
      historyStartDate: day(-7),
      createdAt,
      sample: true,
    },
    {
      id: 'p-spinach',
      name: 'Spinach',
      unit: 'bunch',
      emoji: '🥬',
      estimatedDailySales: 3,
      historyStartDate: day(-7),
      createdAt,
      sample: true,
    },
  ];

  const batch = (input: Omit<Batch, 'condition' | 'offer' | 'movedToFrontAt' | 'createdAt' | 'sample'>): Batch => ({
    ...input,
    condition: 'good',
    offer: null,
    movedToFrontAt: null,
    createdAt: localNoonIso(input.dateReceived),
    sample: true,
  });

  const batches: Batch[] = [
    batch({
      id: 'b-sample-tomatoes',
      productId: 'p-tomatoes',
      qtyReceived: 30,
      qtyRemaining: 30,
      unit: 'kg',
      unitCost: 12,
      sellingPrice: 22,
      dateReceived: day(-4),
      dateType: 'best_before',
      expiryDate: day(2),
      expirySource: 'estimated',
      shelfLifeDays: 6,
    }),
    batch({
      id: 'b-sample-bread-1',
      productId: 'p-bread',
      qtyReceived: 10,
      qtyRemaining: 10,
      unit: 'loaf',
      unitCost: 9,
      sellingPrice: 18,
      dateReceived: day(-2),
      dateType: 'best_before',
      expiryDate: day(0),
      expirySource: 'printed',
    }),
    batch({
      id: 'b-sample-bread-2',
      productId: 'p-bread',
      qtyReceived: 12,
      qtyRemaining: 12,
      unit: 'loaf',
      unitCost: 10,
      sellingPrice: 18,
      dateReceived: day(-1),
      dateType: 'best_before',
      expiryDate: day(1),
      expirySource: 'printed',
    }),
    batch({
      id: 'b-sample-milk-expired',
      productId: 'p-milk',
      qtyReceived: 6,
      qtyRemaining: 6,
      unit: 'L',
      unitCost: 15,
      sellingPrice: 24,
      dateReceived: day(-5),
      dateType: 'use_by',
      expiryDate: day(-1),
      expirySource: 'printed',
    }),
    batch({
      id: 'b-sample-milk-1',
      productId: 'p-milk',
      qtyReceived: 8,
      qtyRemaining: 8,
      unit: 'L',
      unitCost: 15,
      sellingPrice: 24,
      dateReceived: day(-2),
      dateType: 'use_by',
      expiryDate: day(1),
      expirySource: 'printed',
    }),
    batch({
      id: 'b-sample-milk-2',
      productId: 'p-milk',
      qtyReceived: 10,
      qtyRemaining: 10,
      unit: 'L',
      unitCost: 14,
      sellingPrice: 24,
      dateReceived: day(0),
      dateType: 'use_by',
      expiryDate: day(5),
      expirySource: 'printed',
    }),
    batch({
      id: 'b-sample-spinach',
      productId: 'p-spinach',
      qtyReceived: 24,
      qtyRemaining: 24,
      unit: 'bunch',
      unitCost: 6,
      sellingPrice: 12,
      dateReceived: day(-2),
      dateType: 'best_before',
      expiryDate: day(4),
      expirySource: 'estimated',
      shelfLifeDays: 6,
    }),
  ];
  // Tomatoes are the batch the demo asks the trader to check before applying a discount.
  batches[0].condition = 'unchecked';

  const tomatoDiscount = priceAtDiscount(22, 10);
  const breadDiscount = priceAtDiscount(18, 30);

  const sales: Sale[] = [
    // Tomatoes: last 7 days sales are 8, 7, 0, 8, 8, 7, 6. The sold-out day (offset -4) is excluded.
    sampleSale({ today, offset: -7, hour: 10, id: 's-sample-tomatoes-m7', productId: 'p-tomatoes', lines: [{ qty: 8, normalPrice: 22 }] }),
    sampleSale({ today, offset: -6, hour: 10, id: 's-sample-tomatoes-m6', productId: 'p-tomatoes', lines: [{ qty: 7, normalPrice: 22 }] }),
    // offset -5: zero-sale day, so no sale record. It still counts in the 7-day average.
    sampleSale({ today, offset: -4, hour: 10, id: 's-sample-tomatoes-m4', productId: 'p-tomatoes', lines: [{ qty: 8, normalPrice: 22 }] }),
    sampleSale({ today, offset: -3, hour: 10, id: 's-sample-tomatoes-m3', productId: 'p-tomatoes', lines: [{ qty: 8, normalPrice: 22 }] }),
    sampleSale({ today, offset: -2, hour: 10, id: 's-sample-tomatoes-m2', productId: 'p-tomatoes', lines: [{ qty: 7, normalPrice: 22 }] }),
    sampleSale({
      today,
      offset: -1,
      hour: 10,
      id: 's-sample-tomatoes-m1',
      productId: 'p-tomatoes',
      lines: [
        { qty: 4, normalPrice: 22 },
        { qty: 2, normalPrice: 22, paidPrice: tomatoDiscount, offerKind: 'discount', offerPercent: 10 },
      ],
    }),

    // Bread: 7, 7, 7, 0, 7, 7, 7. The zero-sale day counts, so the average is 6 loaves a day.
    sampleSale({ today, offset: -7, hour: 9, id: 's-sample-bread-m7', productId: 'p-bread', lines: [{ qty: 7, normalPrice: 18 }] }),
    sampleSale({ today, offset: -6, hour: 9, id: 's-sample-bread-m6', productId: 'p-bread', lines: [{ qty: 7, normalPrice: 18 }] }),
    sampleSale({ today, offset: -5, hour: 9, id: 's-sample-bread-m5', productId: 'p-bread', lines: [{ qty: 7, normalPrice: 18 }] }),
    sampleSale({ today, offset: -3, hour: 9, id: 's-sample-bread-m3', productId: 'p-bread', lines: [{ qty: 7, normalPrice: 18 }] }),
    sampleSale({ today, offset: -2, hour: 9, id: 's-sample-bread-m2', productId: 'p-bread', lines: [{ qty: 7, normalPrice: 18 }] }),
    sampleSale({
      today,
      offset: -1,
      hour: 9,
      id: 's-sample-bread-m1',
      productId: 'p-bread',
      lines: [
        { qty: 5, normalPrice: 18 },
        { qty: 2, normalPrice: 18, paidPrice: breadDiscount, offerKind: 'discount', offerPercent: 30 },
      ],
    }),

    // Milk: 4, 3, 0, 4, 4, 3, 4. The sold-out day (offset -4) is excluded, so the average is 3 L a day.
    sampleSale({ today, offset: -7, hour: 11, id: 's-sample-milk-m7', productId: 'p-milk', lines: [{ qty: 4, normalPrice: 24 }] }),
    sampleSale({ today, offset: -6, hour: 11, id: 's-sample-milk-m6', productId: 'p-milk', lines: [{ qty: 3, normalPrice: 24 }] }),
    sampleSale({ today, offset: -4, hour: 11, id: 's-sample-milk-m4', productId: 'p-milk', lines: [{ qty: 4, normalPrice: 24 }] }),
    sampleSale({ today, offset: -3, hour: 11, id: 's-sample-milk-m3', productId: 'p-milk', lines: [{ qty: 4, normalPrice: 24 }] }),
    sampleSale({ today, offset: -2, hour: 11, id: 's-sample-milk-m2', productId: 'p-milk', lines: [{ qty: 3, normalPrice: 24 }] }),
    sampleSale({ today, offset: -1, hour: 11, id: 's-sample-milk-m1', productId: 'p-milk', lines: [{ qty: 4, normalPrice: 24 }] }),

    // Spinach: 2, 4, 3, 3, 4, 2, 3 = 21 bunches over 7 days = 3 a day.
    sampleSale({ today, offset: -7, hour: 10, id: 's-sample-spinach-m7', productId: 'p-spinach', lines: [{ qty: 2, normalPrice: 12 }] }),
    sampleSale({ today, offset: -6, hour: 10, id: 's-sample-spinach-m6', productId: 'p-spinach', lines: [{ qty: 4, normalPrice: 12 }] }),
    sampleSale({ today, offset: -5, hour: 10, id: 's-sample-spinach-m5', productId: 'p-spinach', lines: [{ qty: 3, normalPrice: 12 }] }),
    sampleSale({ today, offset: -4, hour: 10, id: 's-sample-spinach-m4', productId: 'p-spinach', lines: [{ qty: 3, normalPrice: 12 }] }),
    sampleSale({ today, offset: -3, hour: 10, id: 's-sample-spinach-m3', productId: 'p-spinach', lines: [{ qty: 4, normalPrice: 12 }] }),
    sampleSale({ today, offset: -2, hour: 10, id: 's-sample-spinach-m2', productId: 'p-spinach', lines: [{ qty: 2, normalPrice: 12 }] }),
    sampleSale({ today, offset: -1, hour: 10, id: 's-sample-spinach-m1', productId: 'p-spinach', lines: [{ qty: 3, normalPrice: 12 }] }),
  ];

  return {
    version: STATE_VERSION,
    seeded: true,
    products,
    batches,
    sales,
    waste: [],
    donations: [],
    soldOutDays: {
      'p-tomatoes': [day(-4)],
      'p-milk': [day(-4)],
    },
  };
}
