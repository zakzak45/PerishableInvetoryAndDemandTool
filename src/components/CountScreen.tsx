import { useMemo, useState } from 'react';
import { getProductStock } from '../domain/forecast';
import type { AppState, DateKey } from '../domain/types';
import { strings as S } from '../i18n/strings';
import { formatQty, formatQtyValue, formatTime } from '../i18n/format';

export function CountScreen({
  state,
  today,
  onSave,
}: {
  state: AppState;
  today: DateKey;
  onSave: (counts: Record<string, number>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const products = state.products.filter((product) => getProductStock(state, product.id, today).physicalQty > 0);

  const diffFor = (productId: string): number | null => {
    const raw = values[productId];
    if (raw === undefined || raw.trim() === '') return null;
    const actual = Number(raw);
    if (!Number.isFinite(actual) || actual < 0) return null;
    const stock = getProductStock(state, productId, today);
    return actual - stock.physicalQty;
  };

  const handleSave = () => {
    const nextErrors: Record<string, string> = {};
    const counts: Record<string, number> = {};
    let hasInput = false;
    for (const product of products) {
      const raw = values[product.id];
      if (raw === undefined || raw.trim() === '') continue;
      const actual = Number(raw);
      if (!Number.isFinite(actual) || actual < 0) {
        nextErrors[product.id] = S.count.invalid(product.name);
        continue;
      }
      counts[product.id] = actual;
      hasInput = true;
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    onSave(counts);
    setLastSavedAt(new Date().toISOString());
    // Keep inputs so the trader can see what they typed; clear them after a short delay.
    window.setTimeout(() => setValues({}), 400);
  };

  if (products.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-title">{S.count.emptyTitle}</div>
        <div className="empty-state-body">{S.count.emptyBody}</div>
      </div>
    );
  }

  return (
    <>
      <div className="card">
        <div className="card-title">{S.count.title}</div>
        <div className="card-sub">{S.count.subtitle}</div>
        <div className="card-sub" style={{ marginTop: 6 }}>{S.count.helper}</div>
      </div>

      {products.map((product) => {
        const stock = getProductStock(state, product.id, today);
        const diff = diffFor(product.id);
        const diffText =
          diff === null
            ? ''
            : diff < 0
              ? S.count.less(formatQty(Math.abs(diff), product.unit))
              : diff > 0
                ? S.count.more(formatQty(diff, product.unit))
                : S.count.matches;
        const diffClass = diff === null ? '' : diff < 0 ? 'less' : diff > 0 ? 'more' : 'same';
        return (
          <div key={product.id} className="count-card">
            <div className="count-row">
              <div className="count-emoji" aria-hidden="true">
                {product.emoji}
              </div>
              <div className="count-info">
                <div className="count-name">{product.name}</div>
                <div className="count-book">{S.count.bookStock(formatQty(stock.physicalQty, product.unit))}</div>
              </div>
              <input
                className="count-input"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                placeholder={S.count.noChange}
                value={values[product.id] ?? ''}
                onChange={(event) => setValues((current) => ({ ...current, [product.id]: event.target.value }))}
                aria-label={S.count.yourCount}
              />
            </div>
            {errors[product.id] && <div className="count-diff less">{errors[product.id]}</div>}
            {!errors[product.id] && diffText && <div className={`count-diff ${diffClass}`}>{diffText}</div>}
          </div>
        );
      })}

      <button type="button" className="btn btn-primary" onClick={handleSave} style={{ marginTop: 8 }}>
        {S.count.save}
      </button>
      {lastSavedAt && (
        <div className="card-sub" style={{ textAlign: 'center', marginTop: 10 }}>
          {S.count.lastSaved(formatTime(lastSavedAt))}
        </div>
      )}
    </>
  );
}
