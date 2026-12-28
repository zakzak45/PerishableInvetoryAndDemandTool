import { useEffect, useMemo, useState } from 'react';
import { DISCOUNT_STEPS } from '../domain/money';
import { getSuggestedAction } from '../domain/actions';
import { suggestedBundlePercent, suggestedDiscountPercent } from '../i18n/format';
import type { AppState, DateKey } from '../domain/types';
import type { BatchRisk } from '../domain/forecast';
import { strings as S } from '../i18n/strings';
import {
  actionLabel,
  expiryLine,
  formatQty,
  formatQtyValue,
  formatRand,
  offerLine,
  perUnit,
} from '../i18n/format';

type Mode = 'discount' | 'bundle' | 'donate' | 'nearby' | 'move' | 'menu';

export function ActionSheet({
  state,
  today,
  batchId,
  forecast,
  riskByBatch,
  onApplyOffer,
  onMovedToFront,
  onDonate,
  onOpenWaste,
  onOpenMessage,
  onClose,
}: {
  state: AppState;
  today: DateKey;
  batchId: string;
  forecast: any;
  riskByBatch: Map<string, BatchRisk>;
  onApplyOffer: (batchId: string, kind: 'discount' | 'bundle', percent: number) => void;
  onMovedToFront: (batchId: string) => void;
  onDonate: (batchId: string, qty: number) => void;
  onOpenWaste: (batchId: string) => void;
  onOpenMessage: (batchId: string, audience: 'customer' | 'buyer') => void;
  onClose: () => void;
}) {
  const batch = state.batches.find((item) => item.id === batchId);
  const product = state.products.find((item) => item.id === batch?.productId);
  const risk = riskByBatch.get(batchId);
  if (!batch || !product || !risk) return null;

  const suggested = getSuggestedAction(risk, today);
  const [mode, setMode] = useState<Mode>(
    suggested.type === 'discount' || suggested.type === 'bundle' || suggested.type === 'donate' || suggested.type === 'nearby' || suggested.type === 'move_front'
      ? (suggested.type === 'move_front' ? 'move' : (suggested.type as Mode))
      : 'menu',
  );

  const suggestedDiscount = suggestedDiscountPercent(risk.daysLeft);
  const suggestedBundle = suggestedBundlePercent(risk.daysLeft);
  const [discountPercent, setDiscountPercent] = useState(suggestedDiscount);
  const [bundlePercent, setBundlePercent] = useState(suggestedBundle);
  const [donateQty, setDonateQty] = useState(() =>
    Math.min(batch.qtyRemaining, Math.max(Math.min(1, batch.qtyRemaining), Math.ceil(risk.atRiskQty - 1e-9))),
  );
  const [belowCostAck, setBelowCostAck] = useState(false);

  useEffect(() => {
    setBelowCostAck(false);
  }, [mode, discountPercent, bundlePercent]);

  const movedToday = batch.movedToFrontAt !== null && batch.movedToFrontAt.startsWith(today);

  const discountPrice = Math.round(batch.sellingPrice * (1 - discountPercent / 100) * 100) / 100;
  const bundlePrice = Math.round(batch.sellingPrice * (1 - bundlePercent / 100) * 100) / 100;
  const discountBelowCost = discountPrice < batch.unitCost - 1e-9;
  const bundleBelowCost = bundlePrice < batch.unitCost - 1e-9;

  const discountSteps = useMemo(
    () => [...new Set([...DISCOUNT_STEPS, suggestedDiscount])].sort((a, b) => a - b),
    [suggestedDiscount],
  );
  const bundleSteps = useMemo(
    () => [...new Set([...DISCOUNT_STEPS, suggestedBundle])].sort((a, b) => a - b),
    [suggestedBundle],
  );

  return (
    <>
      <p className="card-sub" style={{ marginBottom: 8 }}>{S.actionSheet.subtitle(product.name, formatQty(batch.qtyRemaining, product.unit))}</p>
      <p className="card-sub" style={{ marginBottom: 12 }}>{expiryLine(risk)}</p>

      {batch.offer && (
        <div className="batch-offer" style={{ marginBottom: 12 }}>
          <span>{offerLine(batch.offer, product.unit)}</span>
          <button type="button" onClick={() => onOpenMessage(batch.id, 'customer')}>{S.offer.advertise}</button>
        </div>
      )}

      {suggested.type !== 'none' && (
        <div className="card" style={{ padding: 12, marginBottom: 12, background: 'var(--primary-soft)', borderColor: 'var(--primary)' }}>
          <div className="card-title" style={{ color: 'var(--primary-dark)' }}>{S.actions.suggested}</div>
          <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--primary-dark)' }}>{actionLabel(suggested)}</div>
        </div>
      )}

      <div className="chip-row" style={{ marginBottom: 14 }}>
        {(['discount', 'bundle', 'nearby', 'move', 'donate'] as Mode[]).map((candidate) => (
          <button
            key={candidate}
            type="button"
            className={`chip ${mode === candidate ? 'active' : ''}`}
            onClick={() => setMode(candidate)}
          >
            {candidate === 'discount' && S.actions.tabs.discount}
            {candidate === 'bundle' && S.actions.tabs.bundle}
            {candidate === 'nearby' && S.actions.tabs.nearby}
            {candidate === 'move' && S.actions.tabs.move_front}
            {candidate === 'donate' && S.actions.tabs.donate}
          </button>
        ))}
      </div>

      {mode === 'discount' && (
        <div>
          <div className="form-section-title">{S.actionSheet.discountTitle}</div>
          <p className="card-sub" style={{ marginBottom: 10 }}>{S.actionSheet.discountBody}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
            {discountSteps.map((percent) => (
              <button
                key={percent}
                type="button"
                className={`quick-button ${discountPercent === percent ? 'active' : ''}`}
                onClick={() => setDiscountPercent(percent)}
                style={{ minHeight: 58, flexDirection: 'column', gap: 2 }}
              >
                <span>{percent}%</span>
                <span style={{ fontSize: 11, fontWeight: 600 }}>{formatRand(batch.sellingPrice * (1 - percent / 100))}</span>
                {percent === suggestedDiscount && <span style={{ fontSize: 9, color: 'var(--primary-dark)', fontWeight: 800 }}>{S.actionSheet.suggestedTag}</span>}
              </button>
            ))}
          </div>
          <div className="card-sub" style={{ marginBottom: 4 }}>{S.actionSheet.normalPrice(formatRand(batch.sellingPrice), perUnit(product.unit))}</div>
          <div className="card-sub" style={{ marginBottom: 4, fontWeight: 700, color: 'var(--ink)' }}>
            {S.actionSheet.newPrice(formatRand(discountPrice), perUnit(product.unit))}
          </div>
          <div className="card-sub" style={{ marginBottom: 10 }}>
            {S.actionSheet.customerSaves(formatRand(batch.sellingPrice - discountPrice), perUnit(product.unit))}
          </div>
          {discountBelowCost && (
            <div className="error-box">
              <div style={{ fontWeight: 800 }}>{S.actionSheet.belowCostTitle}</div>
              <div style={{ marginTop: 4 }}>
                {S.actionSheet.belowCostBody(formatRand(batch.unitCost), perUnit(product.unit), formatRand(discountPrice), formatRand(batch.unitCost - discountPrice))}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontWeight: 600 }}>
                <input type="checkbox" checked={belowCostAck} onChange={(event) => setBelowCostAck(event.target.checked)} style={{ width: 20, minHeight: 20 }} />
                {S.actionSheet.belowCostAck}
              </label>
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={discountBelowCost && !belowCostAck}
            onClick={() => {
              onApplyOffer(batch.id, 'discount', discountPercent);
              onClose();
            }}
          >
            {discountBelowCost && !belowCostAck
              ? S.actionSheet.applyBelowCostDiscount(discountPercent)
              : S.actionSheet.applyDiscount(discountPercent)}
          </button>
        </div>
      )}

      {mode === 'bundle' && (
        <div>
          <div className="form-section-title">{S.actionSheet.bundleTitle}</div>
          <p className="card-sub" style={{ marginBottom: 10 }}>{S.actionSheet.bundleBody}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
            {bundleSteps.map((percent) => (
              <button
                key={percent}
                type="button"
                className={`quick-button ${bundlePercent === percent ? 'active' : ''}`}
                onClick={() => setBundlePercent(percent)}
                style={{ minHeight: 58, flexDirection: 'column', gap: 2 }}
              >
                <span>{percent}%</span>
                <span style={{ fontSize: 11, fontWeight: 600 }}>{formatRand(batch.sellingPrice * (1 - percent / 100))}</span>
                {percent === suggestedBundle && <span style={{ fontSize: 9, color: 'var(--primary-dark)', fontWeight: 800 }}>{S.actionSheet.suggestedTag}</span>}
              </button>
            ))}
          </div>
          <div className="card-sub" style={{ marginBottom: 4 }}>{S.actionSheet.normalPrice(formatRand(batch.sellingPrice), perUnit(product.unit))}</div>
          <div className="card-sub" style={{ marginBottom: 10, fontWeight: 700, color: 'var(--ink)' }}>
            {S.actionSheet.newPrice(formatRand(bundlePrice), perUnit(product.unit))} · 2+ {S.sell?.otherAmount ?? 'units'}
          </div>
          {bundleBelowCost && (
            <div className="error-box">
              <div style={{ fontWeight: 800 }}>{S.actionSheet.belowCostTitle}</div>
              <div style={{ marginTop: 4 }}>
                {S.actionSheet.belowCostBody(formatRand(batch.unitCost), perUnit(product.unit), formatRand(bundlePrice), formatRand(batch.unitCost - bundlePrice))}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontWeight: 600 }}>
                <input type="checkbox" checked={belowCostAck} onChange={(event) => setBelowCostAck(event.target.checked)} style={{ width: 20, minHeight: 20 }} />
                {S.actionSheet.belowCostAck}
              </label>
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={bundleBelowCost && !belowCostAck}
            onClick={() => {
              onApplyOffer(batch.id, 'bundle', bundlePercent);
              onClose();
            }}
          >
            {bundleBelowCost && !belowCostAck
              ? S.actionSheet.applyBelowCostBundle(bundlePercent)
              : S.actionSheet.applyBundle(bundlePercent)}
          </button>
        </div>
      )}

      {mode === 'donate' && (
        <div>
          <div className="form-section-title">{S.actionSheet.donateTitle}</div>
          <p className="card-sub" style={{ marginBottom: 12 }}>{S.actionSheet.donateBody}</p>
          <div className="field">
            <label>{S.actionSheet.donateQty}</label>
            <div className="stepper">
              <button type="button" disabled={donateQty <= Math.min(1, batch.qtyRemaining)} onClick={() => setDonateQty((value) => Math.max(Math.min(1, batch.qtyRemaining), value - 1))}>
                −
              </button>
              <div className="stepper-value">
                {formatQtyValue(donateQty)}
                <span className="stepper-unit">{product.unit}</span>
              </div>
              <button type="button" disabled={donateQty + 1 > batch.qtyRemaining + 1e-9} onClick={() => setDonateQty((value) => Math.min(batch.qtyRemaining, value + 1))}>
                +
              </button>
            </div>
            {donateQty > risk.atRiskQty + 1e-9 && (
              <div className="hint" style={{ color: 'var(--watch)', fontWeight: 700 }}>{S.actionSheet.donateMoreThanRisk}</div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onDonate(batch.id, donateQty)}
          >
            {S.actionSheet.donateSubmit(formatQty(donateQty, product.unit))}
          </button>
        </div>
      )}

      {mode === 'nearby' && (
        <div>
          <div className="form-section-title">{S.actionSheet.nearbyTitle}</div>
          <p className="card-sub" style={{ marginBottom: 12 }}>{S.actionSheet.nearbyBody}</p>
          <div className="card-sub" style={{ marginBottom: 12, fontWeight: 700, color: 'var(--ink)' }}>
            {S.actionSheet.nearbyPrice(formatRand(batch.sellingPrice), perUnit(product.unit))}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onOpenMessage(batch.id, 'buyer')}>
            {S.actionSheet.nearbySubmit}
          </button>
        </div>
      )}

      {mode === 'move' && (
        <div>
          <div className="form-section-title">{S.actionSheet.moveTitle}</div>
          <p className="card-sub" style={{ marginBottom: 12 }}>{S.actionSheet.moveBody}</p>
          {movedToday && <div className="card-sub" style={{ marginBottom: 12, color: 'var(--watch)', fontWeight: 700 }}>{S.actionSheet.moveAlready}</div>}
          <button
            type="button"
            className="btn btn-primary"
            disabled={movedToday}
            onClick={() => {
              onMovedToFront(batch.id);
              onClose();
            }}
          >
            {S.actionSheet.moveSubmit}
          </button>
        </div>
      )}

      {mode === 'menu' && (
        <div className="card-sub">{S.actions.suggested}: {actionLabel(suggested)}</div>
      )}

      <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 12 }} onClick={() => onOpenWaste(batch.id)}>
        {S.actionSheet.wasteLink}
      </button>
    </>
  );
}
