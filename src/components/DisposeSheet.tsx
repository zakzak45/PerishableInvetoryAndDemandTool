import type { AppState, DateKey } from '../domain/types';
import { formatQty } from '../i18n/format';
import { strings as S } from '../i18n/strings';

export function DisposeSheet({
  state,
  today,
  batchId,
  onDispose,
  onClose,
}: {
  state: AppState;
  today: DateKey;
  batchId: string;
  onDispose: () => void;
  onClose: () => void;
}) {
  const batch = state.batches.find((item) => item.id === batchId);
  const product = state.products.find((item) => item.id === batch?.productId);
  if (!batch || !product) return null;
  const isExpired = batch.dateType === 'use_by' && batch.expiryDate < today;

  return (
    <>
      <p className="card-sub" style={{ marginBottom: 12 }}>{S.dispose.subtitle(product.name, formatQty(batch.qtyRemaining, product.unit))}</p>
      <p style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.4, marginBottom: 8 }}>
        {isExpired ? S.dispose.expired(S.expiry.use_by, new Intl.DateTimeFormat(S.locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(batch.expiryDate + 'T12:00:00'))) : S.dispose.spoiled}
      </p>
      <p className="card-sub" style={{ marginBottom: 16 }}>{S.dispose.body}</p>
      <button type="button" className="btn btn-danger" onClick={onDispose}>
        {S.dispose.submit(formatQty(batch.qtyRemaining, product.unit))}
      </button>
    </>
  );
}
