import type { BatchRisk } from './forecast';
import type { DateKey } from './types';
import {
  expiryKindLabel,
  formatDateLong,
  formatQty,
  formatRand,
  perUnit,
} from '../i18n/format';
import { strings as S } from '../i18n/strings';

export type MessageAudience = 'customer' | 'buyer';

/**
 * Build a short WhatsApp message advertising surplus stock.
 * Returns null unless the batch has been checked good and is safe to sell.
 * A passed use-by date or a spoiled batch is never advertised.
 */
export function buildSurplusMessage(risk: BatchRisk, audience: MessageAudience, _today: DateKey): string | null {
  const { batch, product } = risk;
  if (risk.blocked || risk.expiredUseBy || batch.condition !== 'good') return null;

  // Advertise the surplus. If nothing is at risk (opened from the batch menu), advertise what is left.
  const qty = risk.atRiskQty > 1e-9 ? risk.atRiskQty : batch.qtyRemaining;
  if (qty <= 0) return null;

  const normal = formatRand(batch.sellingPrice);
  const per = perUnit(product.unit);
  let priceLine: string;
  if (batch.offer?.kind === 'discount') {
    priceLine = S.message.discountLine(normal, formatRand(batch.offer.price), per, batch.offer.percent);
  } else if (batch.offer?.kind === 'bundle') {
    priceLine = S.message.bundleLine(normal, formatRand(batch.offer.price), per, batch.offer.percent, batch.offer.minQty);
  } else {
    priceLine = S.message.regularLine(normal, per);
  }

  const label = expiryKindLabel(batch);
  const date = formatDateLong(batch.expiryDate);
  let dateLine: string;
  if (risk.pastBestBefore) dateLine = S.message.datePassedGood(label, date);
  else if (risk.daysLeft === 1) dateLine = S.message.dateToday(label, date);
  else dateLine = S.message.dateLine(label, date);

  if (audience === 'customer') {
    return S.message.customerTemplate({
      emoji: product.emoji,
      product: product.name,
      qty: formatQty(qty, product.unit),
      priceLine,
      dateLine,
    });
  }

  return S.message.buyerTemplate({
    product: product.name.toLowerCase(),
    qty: formatQty(qty, product.unit),
    priceLine,
    dateLine,
  });
}
