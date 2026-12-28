import { fromDateKey, toDateKey } from '../domain/dates';
import { isSellableStock, type BatchRisk } from '../domain/forecast';
import {
  getSuggestedAction,
  nextBundlePercent,
  nextDiscountPercent,
  sumMoneySaved,
  type SuggestedAction,
} from '../domain/actions';
import type { AppState, DateKey, Offer, Unit } from '../domain/types';
import { strings as S } from './strings';

export function formatRand(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  const negative = rounded < 0;
  const [whole, cents] = Math.abs(rounded).toFixed(2).split('.');
  const withThousands = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}R${withThousands}.${cents}`;
}

/** Quantity as text: whole numbers without decimals, otherwise up to 2 decimals, with thousands commas. */
export function formatQtyValue(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  const negative = rounded < 0;
  const [whole, decimals] = Math.abs(rounded).toFixed(2).split('.');
  const withThousands = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const trimmed = decimals.replace(/0+$/, '');
  return `${negative ? '-' : ''}${withThousands}${trimmed ? `.${trimmed}` : ''}`;
}

export function unitWord(unit: Unit, qty: number): string {
  const words = S.units[unit];
  return Math.abs(qty - 1) < 1e-9 ? words.one : words.many;
}

/** For "per kg", "per loaf", "per item" and similar phrases. */
export function perUnit(unit: Unit): string {
  return S.units[unit].one;
}

export function formatQty(qty: number, unit: Unit): string {
  return `${formatQtyValue(qty)} ${unitWord(unit, qty)}`;
}

/** "is" for amounts like 6 kg, "are" for plural count nouns like 6 loaves. */
export function qtyVerb(qty: number, unit: Unit): string {
  if (unit === 'kg' || unit === 'g' || unit === 'L') return 'is';
  return Math.abs(qty - 1) < 1e-9 ? 'is' : 'are';
}

export function formatRate(rate: number, unit: Unit): string {
  // A daily rate is a rate, not a count, so "kg" or "loaves" is used without singular switching.
  const word = rate === 1 ? unitWord(unit, 1) : S.units[unit].many;
  return `${formatQtyValue(rate)} ${word}`;
}

export function daysText(count: number): string {
  return count === 1 ? S.days.one : S.days.many(count);
}

export function formatDateShort(key: DateKey): string {
  return new Intl.DateTimeFormat(S.locale, { day: 'numeric', month: 'short' }).format(fromDateKey(key));
}

export function formatDateLong(key: DateKey): string {
  return new Intl.DateTimeFormat(S.locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(fromDateKey(key));
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat(S.locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function expiryKindLabel(batch: { dateType: 'use_by' | 'best_before'; expirySource: 'printed' | 'estimated' }): string {
  if (batch.dateType === 'use_by') {
    return batch.expirySource === 'estimated' ? S.expiry.estimatedUseBy : S.expiry.use_by;
  }
  return batch.expirySource === 'estimated' ? S.expiry.estimatedBestBefore : S.expiry.best_before;
}

/** One line that says what date is on the pack and how many selling days remain. */
export function expiryLine(risk: BatchRisk): string {
  const label = expiryKindLabel(risk.batch);
  const date = formatDateLong(risk.batch.expiryDate);
  if (risk.rawDaysLeft <= 0) {
    const daysPast = Math.max(1, 1 - risk.rawDaysLeft);
    return S.expiry.passed(label, date, daysText(daysPast));
  }
  if (risk.daysLeft === 1) return S.expiry.dueToday(label, date);
  return S.expiry.dueFuture(label, date, daysText(risk.daysLeft));
}

/** Short basis for the daily rate: source, how many days, and which days were included or skipped. */
export function forecastRateParts(risk: BatchRisk): string[] {
  const rate = formatRate(risk.dailyRate, risk.product.unit);
  if (risk.rateSource === 'estimate') {
    return [
      risk.historyDays === 0 ? S.rate.estimateNoHistory(rate) : S.rate.estimateShort(rate, risk.historyDays),
    ];
  }
  const parts = [S.rate.fromSales(rate, risk.historyDays)];
  if (risk.zeroSaleDays > 0) parts.push(S.rate.zeroIncluded(risk.zeroSaleDays));
  if (risk.skippedSoldOutDays > 0) parts.push(S.rate.soldOutSkipped(risk.skippedSoldOutDays));
  return parts;
}

/** Plain-language reason for the risk figure. */
export function forecastReason(risk: BatchRisk): string {
  if (risk.expiredUseBy) return S.reason.expiredUseBy;
  if (risk.batch.condition === 'spoiled') return S.reason.spoiled;

  const unit = risk.product.unit;
  const have = formatQty(risk.cumulativeQty, unit);
  const verb = qtyVerb(risk.cumulativeQty, unit);

  if (risk.daysLeft === 0) return S.reason.lastDay({ have, verb });

  const days = daysText(risk.daysLeft);
  const capacityQty = risk.dailyRate * risk.daysLeft;
  const likely = formatQty(capacityQty, unit);

  if (risk.atRiskQty <= 1e-9) {
    return S.reason.ok({
      have,
      rate: formatRate(risk.dailyRate, unit),
      capacity: likely,
      days,
    });
  }

  const atRisk = formatQty(risk.atRiskQty, unit);
  const atRiskVerb = qtyVerb(risk.atRiskQty, unit);

  if (risk.earlierAtRisk > 1e-9) {
    const earlier = formatQty(risk.earlierAtRisk, unit);
    return S.reason.atRiskEarlier({
      have,
      likely,
      days,
      earlier,
      earlierVerb: qtyVerb(risk.earlierAtRisk, unit),
      risk: atRisk,
      verb: atRiskVerb,
    });
  }

  return S.reason.atRisk({ have, likely, days, risk: atRisk, verb: atRiskVerb });
}

export function actionLabel(action: SuggestedAction): string {
  switch (action.type) {
    case 'check':
      return S.actions.checkFirst;
    case 'dispose':
      return S.actions.dispose;
    case 'discount':
      return S.actions.applyDiscount(action.percent ?? 10);
    case 'bundle':
      return S.actions.makeBundle(action.minQty ?? 2, action.percent ?? 25);
    case 'nearby':
      return S.actions.offerBuyer;
    case 'move_front':
      return S.actions.moveFront;
    case 'donate':
      return S.actions.donate;
    default:
      return '';
  }
}

export function suggestedFor(risk: BatchRisk, today: DateKey): SuggestedAction {
  return getSuggestedAction(risk, today);
}

export function suggestedDiscountPercent(daysLeft: number): number {
  return nextDiscountPercent(daysLeft);
}

export function suggestedBundlePercent(daysLeft: number): number {
  return nextBundlePercent(daysLeft);
}

export function offerLine(offer: Offer, unit: Unit): string {
  if (offer.kind === 'bundle') return S.offer.liveBundle(offer.percent, formatRand(offer.price), offer.minQty);
  return S.offer.liveDiscount(offer.percent, formatRand(offer.price), perUnit(unit));
}

export function offerPriceLine(batch: { offer: Offer | null; sellingPrice: number; unit: Unit }): string {
  if (batch.offer) return offerLine(batch.offer, batch.unit);
  return `${formatRand(batch.sellingPrice)} per ${perUnit(batch.unit)}`;
}

export function historyDaysFor(productId: string, risks: BatchRisk[]): number {
  return risks.find((risk) => risk.product.id === productId)?.historyDays ?? 0;
}

/** Today's key and the money saved to date, ready for summary cards. */
export function moneySavedToDate(state: AppState): number {
  return sumMoneySaved(state.sales);
}

export function hasSellableStock(risk: BatchRisk, today: DateKey): boolean {
  return isSellableStock(risk.batch, today);
}

export function todayKey(): DateKey {
  return toDateKey(new Date());
}
