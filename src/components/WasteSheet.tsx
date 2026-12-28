import { useState } from 'react';
import type { AppState, DateKey, WasteReason } from '../domain/types';
import { formatQty, formatQtyValue } from '../i18n/format';
import { strings as S } from '../i18n/strings';

const REASONS: WasteReason[] = ['spoiled', 'damaged', 'expired', 'count', 'other'];

export function WasteSheet({
  state,
  today,
  batchId,
  onWaste,
  onClose,
}: {
  state: AppState;
  today: DateKey;
  batchId: string;
  onWaste: (batchId: string, qty: number, reason: WasteReason) => void;
  onClose: () => void;
}) {
  const batch = state.batches.find((item) => item.id === batchId);
  const product = state.products.find((item) => item.id === batch?.productId);
  if (!batch || !product) return null;

  const initialReason: WasteReason =
    batch.condition === 'spoiled' ? 'spoiled' : batch.dateType === 'use_by' && batch.expiryDate < today ? 'expired' : 'damaged';

  const [reason, setReason] = useState<WasteReason>(initialReason);
  const [qty, setQty] = useState(String(batch.qtyRemaining));

  const amount = Number(qty);
  const valid = Number.isFinite(amount) && amount > 0 && amount <= batch.qtyRemaining + 1e-9;

  return (
    <>
      <p className="card-sub" style={{ marginBottom: 12 }}>{S.waste.subtitle(product.name, formatQty(batch.qtyRemaining, product.unit))}</p>
      <p className="card-sub" style={{ marginBottom: 12 }}>{S.waste.instruction}</p>

      <div className="field">
        <label>{S.waste.reasonLabel}</label>
        <div className="chip-row">
          {REASONS.map((candidate) => (
            <button
              key={candidate}
              type="button"
              className={`chip ${reason === candidate ? 'active' : ''}`}
              onClick={() => setReason(candidate)}
            >
              {S.waste.reasons[candidate]}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="waste-qty">{S.waste.qtyLabel(product.unit)}</label>
        <input
          id="waste-qty"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.1"
          value={qty}
          onChange={(event) => setQty(event.target.value)}
        />
        {!valid && amount > 0 && (
          <div className="error">{S.waste.tooMuch(formatQty(batch.qtyRemaining, product.unit))}</div>
        )}
        {reason === 'spoiled' && <div className="hint">{S.waste.spoiledNote}</div>}
      </div>

      <button
        type="button"
        className="btn btn-danger"
        disabled={!valid}
        onClick={() => onWaste(batch.id, amount, reason)}
      >
        {S.waste.submit(formatQty(amount > 0 ? amount : batch.qtyRemaining, product.unit))}
      </button>
    </>
  );
}
