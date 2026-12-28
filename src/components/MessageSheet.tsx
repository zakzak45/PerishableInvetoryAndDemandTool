import { useEffect, useState } from 'react';
import type { AppState, DateKey } from '../domain/types';
import type { BatchRisk } from '../domain/forecast';
import { buildSurplusMessage } from '../domain/messages';
import { strings as S } from '../i18n/strings';
import { formatQty } from '../i18n/format';

export function MessageSheet({
  state,
  today,
  batchId,
  audience: initialAudience,
  riskByBatch,
  onClose,
}: {
  state: AppState;
  today: DateKey;
  batchId: string;
  audience: 'customer' | 'buyer';
  riskByBatch: Map<string, BatchRisk>;
  onClose: () => void;
}) {
  const [audience, setAudience] = useState<'customer' | 'buyer'>(initialAudience);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const risk = riskByBatch.get(batchId);

  useEffect(() => {
    if (!risk) return;
    const message = buildSurplusMessage(risk, audience, today);
    setText(message ?? S.message.safetyNote);
  }, [risk, audience, today]);

  const batch = state.batches.find((item) => item.id === batchId);
  const product = state.products.find((item) => item.id === batch?.productId);
  const safe = !!risk && !risk.blocked && risk.batch.condition === 'good';

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function handleShare() {
    if (navigator.share) {
      navigator.share({ text }).catch(() => undefined);
      return;
    }
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <>
      <p className="card-sub" style={{ marginBottom: 12 }}>
        {product ? `${product.emoji} ${product.name} · ${formatQty(batch!.qtyRemaining, product.unit)}` : ''}
      </p>

      <div className="chip-row" style={{ marginBottom: 12 }}>
        <button type="button" className={`chip ${audience === 'customer' ? 'active' : ''}`} onClick={() => setAudience('customer')}>
          {S.message.customer}
        </button>
        <button type="button" className={`chip ${audience === 'buyer' ? 'active' : ''}`} onClick={() => setAudience('buyer')}>
          {S.message.buyer}
        </button>
      </div>

      {!safe && <div className="error-box">{S.message.safetyNote}</div>}

      <div className="field">
        <label htmlFor="message-text">{S.message.editLabel}</label>
        <textarea id="message-text" value={text} onChange={(event) => setText(event.target.value)} />
      </div>

      {!navigator.onLine && <div className="card-sub" style={{ marginBottom: 12 }}>{S.message.offlineNote}</div>}

      <div className="btn-row">
        <button type="button" className="btn btn-secondary" onClick={handleCopy}>
          {copied ? S.message.copied : S.message.copy}
        </button>
        <button type="button" className="btn btn-primary" onClick={handleShare}>
          {typeof navigator.share === 'function' ? S.message.share : S.message.openWhatsApp}
        </button>
      </div>
    </>
  );
}
