import type { AppState, DateKey } from '../domain/types';
import { formatQty } from '../i18n/format';
import { strings as S } from '../i18n/strings';

export function CheckSheet({
  state,
  today,
  batchId,
  onGood,
  onSpoiled,
  onClose,
}: {
  state: AppState;
  today: DateKey;
  batchId: string;
  onGood: () => void;
  onSpoiled: () => void;
  onClose: () => void;
}) {
  const batch = state.batches.find((item) => item.id === batchId);
  const product = state.products.find((item) => item.id === batch?.productId);
  if (!batch || !product) return null;

  return (
    <>
      <p className="card-sub" style={{ marginBottom: 12 }}>{S.check.subtitle(product.name, formatQty(batch.qtyRemaining, product.unit))}</p>
      <p style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.4, marginBottom: 8 }}>{S.check.instruction}</p>
      <p className="card-sub" style={{ marginBottom: 16 }}>{S.check.why}</p>

      <div style={{ display: 'grid', gap: 10 }}>
        <button type="button" className="btn btn-primary" onClick={onGood}>
          {S.check.goodTitle}
          <span style={{ fontWeight: 500, fontSize: 12, opacity: 0.9 }}>· {S.check.goodBody}</span>
        </button>
        <button type="button" className="btn btn-danger" onClick={onSpoiled}>
          {S.check.spoiledTitle}
          <span style={{ fontWeight: 500, fontSize: 12, opacity: 0.9 }}>· {S.check.spoiledBody}</span>
        </button>
      </div>
      <p className="card-sub" style={{ marginTop: 14, textAlign: 'center' }}>{S.check.safeNote}</p>
    </>
  );
}
