import { AlertTriangle, Package } from 'lucide-react';
import { getProductRisks, getProductStock } from '../domain/forecast';
import { sortBatchesFefo } from '../domain/forecast';
import type { AppState, DateKey } from '../domain/types';
import type { ForecastResult } from '../domain/forecast';
import { strings as S } from '../i18n/strings';
import { expiryLine, formatQty, formatQtyValue, formatRand, offerLine } from '../i18n/format';

export function SellScreen({
  state,
  today,
  forecast,
  onRecordSale,
  onOpenSellOther,
}: {
  state: AppState;
  today: DateKey;
  forecast: ForecastResult;
  onRecordSale: (productId: string, qty: number) => void;
  onOpenSellOther: (productId: string) => void;
}) {
  const productCards = state.products
    .map((product) => {
      const stock = getProductStock(state, product.id, today);
      const risks = getProductRisks(forecast.risks, product.id);
      const sellableBatches = sortBatchesFefo(
        state.batches.filter((batch) => batch.productId === product.id && batch.qtyRemaining > 0),
      );
      const sellableRisk = risks.find((risk) => risk.batch.qtyRemaining > 0 && risk.batch.condition !== 'spoiled');
      const earliestSellable = sellableBatches.find((batch) => {
        const risk = risks.find((item) => item.batch.id === batch.id);
        return risk ? risk.batch.qtyRemaining > 0 : false;
      });
      const blockedQty = stock.blockedQty;
      const needsCheckQty = stock.needsCheckQty;
      return { product, stock, risks, sellableBatches, earliestSellable, blockedQty, needsCheckQty };
    })
    .filter((item) => item.stock.physicalQty > 0)
    .sort((a, b) => {
      const aEarliest = a.earliestSellable?.expiryDate ?? '9999-12-31';
      const bEarliest = b.earliestSellable?.expiryDate ?? '9999-12-31';
      if (aEarliest !== bEarliest) return aEarliest.localeCompare(bEarliest);
      return a.product.name.localeCompare(b.product.name);
    });

  if (productCards.length === 0) {
    return (
      <div className="empty-state">
        <Package />
        <div className="empty-state-title">{S.sell.emptyTitle}</div>
        <div className="empty-state-body">{S.sell.emptyBody}</div>
      </div>
    );
  }

  return (
    <>
      {productCards.map(({ product, stock, risks, earliestSellable, blockedQty, needsCheckQty }) => {
        const presets = [1, 2, 5];
        const offer = risks.find((risk) => risk.batch.offer)?.batch.offer ?? null;
        const offerRisk = offer ? risks.find((risk) => risk.batch.offer === offer) : null;
        const hasOffer = !!offer;
        return (
          <div key={product.id} className="product-card">
            <div className="product-card-top">
              <div className="product-card-emoji" aria-hidden="true">
                {product.emoji}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="product-card-name">{product.name}</div>
                <div className="product-card-sub">
                  {stock.sellableQty > 0
                    ? S.sell.ready(formatQty(stock.sellableQty, product.unit))
                    : S.sell.noSafeStock}
                </div>
                {needsCheckQty > 0 && <div className="product-card-warning">{S.sell.needsCheckWarning(formatQty(needsCheckQty, product.unit))}</div>}
                {blockedQty > 0 && <div className="product-card-warning">{S.sell.blockedWarning(formatQty(blockedQty, product.unit))}</div>}
                {hasOffer && offerRisk && (
                  <div className="product-card-offer">
                    {S.sell.offerLive}: {offerLine(offer!, product.unit)}
                  </div>
                )}
                {earliestSellable && stock.sellableQty > 0 && (
                  <div className="product-card-sub" style={{ marginTop: 4 }}>
                    {S.sell.nextToSell(expiryLine(risks.find((risk) => risk.batch.id === earliestSellable.id)!))}
                  </div>
                )}
              </div>
            </div>

            <div className="sell-grid">
              {stock.sellableQty > 0 ? (
                <>
                  <div className="btn-row-3">
                    {presets.map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        className="sell-button"
                        disabled={qty > stock.sellableQty + 1e-9}
                        onClick={() => onRecordSale(product.id, qty)}
                      >
                        {S.sell.sellQty(formatQty(qty, product.unit))}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="sell-button secondary" onClick={() => onOpenSellOther(product.id)}>
                    {S.sell.otherAmount}
                  </button>
                </>
              ) : (
                <button type="button" className="sell-button secondary" disabled>
                  {S.sell.noSafeStock}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
