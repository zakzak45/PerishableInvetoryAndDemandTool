import { useState } from 'react';
import { getProductStock } from '../domain/forecast';
import type { AppState, DateKey } from '../domain/types';
import { strings as S } from '../i18n/strings';
import { formatQty, formatQtyValue } from '../i18n/format';

export function SellOtherSheet({
  state,
  today,
  productId,
  onRecordSale,
  onClose,
}: {
  state: AppState;
  today: DateKey;
  productId: string;
  onRecordSale: (productId: string, qty: number) => void;
  onClose: () => void;
}) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return null;
  const stock = getProductStock(state, productId, today);
  const [value, setValue] = useState('1');
  const amount = Number(value);
  const valid = Number.isFinite(amount) && amount > 0 && amount <= stock.sellableQty + 1e-9;

  return (
    <>
      <p className="card-sub" style={{ marginBottom: 12 }}>{S.sellOther.available(formatQty(stock.sellableQty, product.unit))}</p>
      <div className="field">
        <label htmlFor="sell-other-qty">{S.sellOther.label(product.unit)}</label>
        <input
          id="sell-other-qty"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.1"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        {!valid && value.trim() !== '' && (
          <div className="error">{S.sellOther.invalid(formatQty(stock.sellableQty, product.unit))}</div>
        )}
        <div className="quick-row">
          {[1, 2, 5].map((preset) => (
            <button
              key={preset}
              type="button"
              className="quick-button"
              disabled={preset > stock.sellableQty + 1e-9}
              onClick={() => setValue(String(preset))}
            >
              {formatQtyValue(preset)} {product.unit}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!valid}
        onClick={() => {
          onRecordSale(productId, amount);
          onClose();
        }}
      >
        {S.sellOther.submit}
      </button>
    </>
  );
}
