export type Unit = 'kg' | 'g' | 'L' | 'loaf' | 'bunch' | 'each' | 'packet';
export type DateType = 'use_by' | 'best_before';
export type ExpirySource = 'printed' | 'estimated';
export type Condition = 'unchecked' | 'good' | 'spoiled';
export type OfferKind = 'discount' | 'bundle';
export type WasteReason = 'spoiled' | 'expired' | 'damaged' | 'count' | 'other';
export type DateKey = string; // YYYY-MM-DD in the device's local time

export interface Product {
  id: string;
  name: string;
  unit: Unit;
  emoji: string;
  /** The trader's own units-per-day guess. Used only while history is under 3 days. */
  estimatedDailySales: number;
  /** First date this product was tracked. Zero-sale days count from this date. */
  historyStartDate: DateKey;
  createdAt: string;
  sample?: boolean;
}

export interface Offer {
  kind: OfferKind;
  percent: number;
  /** Price per unit after the offer, rounded to cents. */
  price: number;
  /** 1 for a normal discount. 2+ means the price applies only when at least this many units are bought from this batch. */
  minQty: number;
  appliedAt: string;
}

export interface Batch {
  id: string;
  productId: string;
  qtyReceived: number;
  qtyRemaining: number;
  unit: Unit;
  unitCost: number;
  sellingPrice: number;
  dateReceived: DateKey;
  dateType: DateType;
  expiryDate: DateKey;
  expirySource: ExpirySource;
  shelfLifeDays?: number;
  condition: Condition;
  offer: Offer | null;
  movedToFrontAt: string | null;
  createdAt: string;
  sample?: boolean;
}

export interface SaleLine {
  batchId: string | null;
  productId: string;
  qty: number;
  normalPrice: number;
  paidPrice: number;
  offerKind: OfferKind | null;
  offerPercent: number;
  /** Normal price minus paid price, for units that actually sold on an offer. Zero for normal sales. */
  moneySaved: number;
}

export interface Sale {
  id: string;
  at: string;
  date: DateKey;
  lines: SaleLine[];
  total: number;
  sample?: boolean;
}

export interface Waste {
  id: string;
  at: string;
  date: DateKey;
  productId: string;
  batchId: string | null;
  qty: number;
  reason: WasteReason;
  sample?: boolean;
}

export interface Donation {
  id: string;
  at: string;
  date: DateKey;
  productId: string;
  batchId: string;
  qty: number;
  sample?: boolean;
}

export interface AppState {
  version: number;
  /** True once the app has been opened (or reset), so sample data is not re-added after a fresh start. */
  seeded: boolean;
  products: Product[];
  batches: Batch[];
  sales: Sale[];
  waste: Waste[];
  donations: Donation[];
  /** productId -> local dates where the product ended the day with no sellable stock. */
  soldOutDays: Record<string, DateKey[]>;
}

export const STATE_VERSION = 1;
