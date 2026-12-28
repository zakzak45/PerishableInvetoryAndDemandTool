import { addDaysKey, daysBetweenKeys } from './dates';
import type { AppState, Batch, DateKey, Product, Sale } from './types';
import { roundMoney } from './money';

export const HISTORY_WINDOW_DAYS = 7;
export const MIN_HISTORY_DAYS = 3;

export type RateSource = 'sales' | 'estimate';
export type RiskStatus = 'act' | 'watch' | 'ok';

export interface DailyRateInfo {
  dailyRate: number;
  source: RateSource;
  /** Days that count towards the average: elapsed days in the window, minus sold-out days. */
  historyDays: number;
  zeroSaleDays: number;
  skippedSoldOutDays: number;
  soldQty: number;
  windowStart: DateKey;
  windowEnd: DateKey;
}

export interface BatchRisk {
  batch: Batch;
  product: Product;
  /** Selling days left, including today. Never negative. */
  daysLeft: number;
  /** daysBetween(today, expiry) + 1. Zero or less means the printed date has passed. */
  rawDaysLeft: number;
  expiredUseBy: boolean;
  pastBestBefore: boolean;
  /** True when the batch is expired use-by or marked spoiled. It must not be sold or donated. */
  blocked: boolean;
  dailyRateInfo: DailyRateInfo;
  dailyRate: number;
  rateSource: RateSource;
  historyDays: number;
  zeroSaleDays: number;
  skippedSoldOutDays: number;
  /** Total sellable quantity of this product from the earliest expiry up to and including this batch. */
  cumulativeQty: number;
  /** Quantity already at risk in earlier-expiring sellable batches of the same product. */
  earlierAtRisk: number;
  atRiskQty: number;
  atRiskMoney: number;
  status: RiskStatus;
}

export interface ForecastTotals {
  moneyAtRisk: number;
  atRiskBatchCount: number;
  actCount: number;
  watchCount: number;
  okCount: number;
}

export interface ForecastResult {
  risks: BatchRisk[];
  totals: ForecastTotals;
}

/** Selling days remaining, including today. */
export function getDaysLeft(expiryDate: DateKey, today: DateKey): number {
  return Math.max(0, daysBetweenKeys(today, expiryDate) + 1);
}

export function getRawDaysLeft(expiryDate: DateKey, today: DateKey): number {
  return daysBetweenKeys(today, expiryDate) + 1;
}

/** A passed use-by date is a safety block, not a quality warning. */
export function isExpiredUseBy(batch: Batch, today: DateKey): boolean {
  return batch.dateType === 'use_by' && batch.expiryDate < today;
}

/** Passed best-before is a quality warning. It can still be sold or donated after a good condition check. */
export function isPastBestBefore(batch: Batch, today: DateKey): boolean {
  return batch.dateType === 'best_before' && batch.expiryDate < today;
}

/** Cannot be sold or donated at all. */
export function isBlocked(batch: Batch, today: DateKey): boolean {
  return isExpiredUseBy(batch, today) || batch.condition === 'spoiled';
}

/**
 * Stock that can be sold right now.
 * Normal stock can be sold before any check. Past best-before needs a "good" visual check first.
 */
export function isSellableStock(batch: Batch, today: DateKey): boolean {
  if (batch.qtyRemaining <= 0 || isBlocked(batch, today)) return false;
  if (isPastBestBefore(batch, today) && batch.condition !== 'good') return false;
  return true;
}

/**
 * Average units sold per day over the last 7 trading days ending yesterday.
 * Zero-sale days count. Sold-out days do not. With under 3 days of history, use the trader's estimate.
 */
export function getDailyRate(
  product: Product,
  sales: Sale[],
  soldOutDays: Record<string, DateKey[]>,
  today: DateKey,
): DailyRateInfo {
  const windowStart = addDaysKey(today, -HISTORY_WINDOW_DAYS);
  const windowEnd = addDaysKey(today, -1);
  const soldOut = new Set(soldOutDays[product.id] ?? []);

  const qtyByDate = new Map<DateKey, number>();
  for (const sale of sales) {
    if (sale.date < windowStart || sale.date > windowEnd) continue;
    for (const line of sale.lines) {
      if (line.productId !== product.id) continue;
      qtyByDate.set(sale.date, (qtyByDate.get(sale.date) ?? 0) + line.qty);
    }
  }

  let historyDays = 0;
  let zeroSaleDays = 0;
  let skippedSoldOutDays = 0;
  let soldQty = 0;

  for (let offset = -HISTORY_WINDOW_DAYS; offset <= -1; offset += 1) {
    const day = addDaysKey(today, offset);
    if (day < product.historyStartDate) continue;
    if (soldOut.has(day)) {
      skippedSoldOutDays += 1;
      continue;
    }
    const qty = qtyByDate.get(day) ?? 0;
    historyDays += 1;
    soldQty += qty;
    if (qty === 0) zeroSaleDays += 1;
  }

  if (historyDays < MIN_HISTORY_DAYS) {
    return {
      dailyRate: product.estimatedDailySales,
      source: 'estimate',
      historyDays,
      zeroSaleDays,
      skippedSoldOutDays,
      soldQty,
      windowStart,
      windowEnd,
    };
  }

  return {
    dailyRate: soldQty / historyDays,
    source: 'sales',
    historyDays,
    zeroSaleDays,
    skippedSoldOutDays,
    soldQty,
    windowStart,
    windowEnd,
  };
}

function statusFor(blocked: boolean, atRiskQty: number, daysLeft: number): RiskStatus {
  if (blocked) return 'act';
  if (atRiskQty <= 0) return 'ok';
  return daysLeft <= 2 ? 'act' : 'watch';
}

function compareExpiry(a: Batch, b: Batch): number {
  return (
    a.expiryDate.localeCompare(b.expiryDate) ||
    a.dateReceived.localeCompare(b.dateReceived) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)
  );
}

/** First-expiry, first-out order. Blocked stock is sorted too, but never sold. */
export function sortBatchesFefo(batches: Batch[]): Batch[] {
  return [...batches].sort(compareExpiry);
}

/**
 * Work out risk for every batch with stock left.
 *
 * Sellable batches are processed in expiry order:
 *   at_risk = max(0, cumulative_qty - daily_rate * days_left - earlier_at_risk)
 *   money_at_risk = at_risk * unit_cost
 *
 * Expired use-by or spoiled batches are handled separately: all of their stock is at risk
 * and they do not count as supply for later batches.
 */
export function evaluateStock(state: AppState, today: DateKey): ForecastResult {
  const risks: BatchRisk[] = [];

  for (const product of state.products) {
    const productBatches = sortBatchesFefo(
      state.batches.filter((batch) => batch.productId === product.id && batch.qtyRemaining > 0),
    );
    if (productBatches.length === 0) continue;

    const dailyRateInfo = getDailyRate(product, state.sales, state.soldOutDays, today);
    let cumulativeQty = 0;
    let earlierAtRisk = 0;

    for (const batch of productBatches) {
      const rawDaysLeft = getRawDaysLeft(batch.expiryDate, today);
      const daysLeft = Math.max(0, rawDaysLeft);
      const expiredUseBy = isExpiredUseBy(batch, today);
      const pastBestBefore = isPastBestBefore(batch, today);
      const blocked = expiredUseBy || batch.condition === 'spoiled';

      let batchCumulative: number;
      let batchEarlierRisk: number;
      let atRiskQty: number;

      if (blocked) {
        batchCumulative = batch.qtyRemaining;
        batchEarlierRisk = earlierAtRisk;
        atRiskQty = batch.qtyRemaining;
      } else {
        cumulativeQty += batch.qtyRemaining;
        batchCumulative = cumulativeQty;
        batchEarlierRisk = earlierAtRisk;
        const likelyToSell = dailyRateInfo.dailyRate * daysLeft;
        atRiskQty = Math.max(0, cumulativeQty - likelyToSell - earlierAtRisk);
        earlierAtRisk += atRiskQty;
      }

      risks.push({
        batch,
        product,
        daysLeft,
        rawDaysLeft,
        expiredUseBy,
        pastBestBefore,
        blocked,
        dailyRateInfo,
        dailyRate: dailyRateInfo.dailyRate,
        rateSource: dailyRateInfo.source,
        historyDays: dailyRateInfo.historyDays,
        zeroSaleDays: dailyRateInfo.zeroSaleDays,
        skippedSoldOutDays: dailyRateInfo.skippedSoldOutDays,
        cumulativeQty: batchCumulative,
        earlierAtRisk: batchEarlierRisk,
        atRiskQty,
        atRiskMoney: roundMoney(atRiskQty * batch.unitCost),
        status: statusFor(blocked, atRiskQty, daysLeft),
      });
    }
  }

  risks.sort((a, b) => {
    const moneyDiff = b.atRiskMoney - a.atRiskMoney;
    if (moneyDiff !== 0) return moneyDiff;
    const aHasRisk = a.atRiskQty > 0 ? 0 : 1;
    const bHasRisk = b.atRiskQty > 0 ? 0 : 1;
    if (aHasRisk !== bHasRisk) return aHasRisk - bHasRisk;
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return (
      a.batch.expiryDate.localeCompare(b.batch.expiryDate) ||
      a.product.name.localeCompare(b.product.name) ||
      a.batch.id.localeCompare(b.batch.id)
    );
  });

  const totals: ForecastTotals = {
    moneyAtRisk: roundMoney(risks.reduce((sum, risk) => sum + risk.atRiskMoney, 0)),
    atRiskBatchCount: risks.filter((risk) => risk.atRiskQty > 0).length,
    actCount: risks.filter((risk) => risk.status === 'act').length,
    watchCount: risks.filter((risk) => risk.status === 'watch').length,
    okCount: risks.filter((risk) => risk.status === 'ok').length,
  };

  return { risks, totals };
}

export interface ProductStock {
  /** Everything physically on the shelf, including unsafe stock. */
  physicalQty: number;
  /** Stock that can be sold right now. */
  sellableQty: number;
  /** Expired use-by or spoiled stock waiting to be disposed of. */
  blockedQty: number;
  /** Past best-before, still unchecked. Not blocked, but needs a check before it can be sold. */
  needsCheckQty: number;
}

export function getProductStock(state: AppState, productId: string, today: DateKey): ProductStock {
  let physicalQty = 0;
  let sellableQty = 0;
  let blockedQty = 0;
  let needsCheckQty = 0;
  for (const batch of state.batches) {
    if (batch.productId !== productId || batch.qtyRemaining <= 0) continue;
    physicalQty += batch.qtyRemaining;
    if (isBlocked(batch, today)) blockedQty += batch.qtyRemaining;
    else if (isSellableStock(batch, today)) sellableQty += batch.qtyRemaining;
    else if (isPastBestBefore(batch, today)) needsCheckQty += batch.qtyRemaining;
  }
  return {
    physicalQty: Math.round(physicalQty * 1000) / 1000,
    sellableQty: Math.round(sellableQty * 1000) / 1000,
    blockedQty: Math.round(blockedQty * 1000) / 1000,
    needsCheckQty: Math.round(needsCheckQty * 1000) / 1000,
  };
}

/** Risks for one product, in expiry order (the same order used for the forecast). */
export function getProductRisks(risks: BatchRisk[], productId: string): BatchRisk[] {
  return risks.filter((risk) => risk.product.id === productId).sort((a, b) => compareExpiry(a.batch, b.batch));
}
