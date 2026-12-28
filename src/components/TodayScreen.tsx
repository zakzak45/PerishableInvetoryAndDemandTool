import { AlertTriangle, CheckCircle2, Eye, MoreHorizontal, Plus, ShieldAlert } from 'lucide-react';
import { getProductStock } from '../domain/forecast';
import { getSuggestedAction, type SuggestedAction } from '../domain/actions';
import type { AppState, DateKey } from '../domain/types';
import type { ForecastResult } from '../domain/forecast';
import { strings as S } from '../i18n/strings';
import {
  actionLabel,
  expiryLine,
  forecastRateParts,
  forecastReason,
  formatQty,
  formatQtyValue,
  formatRand,
  offerLine,
  suggestedFor,
} from '../i18n/format';

export function TodayScreen({
  state,
  today,
  forecast,
  hasSampleData,
  moneySavedAll,
  onStartFresh,
  onAddStock,
  onLoadSample,
  onOpenCheck,
  onOpenAction,
  onOpenDispose,
  onOpenWaste,
  onOpenMessage,
  onMovedToFront,
  onApplyOffer,
  onDonate,
  onDispose,
  onWaste,
}: {
  state: AppState;
  today: DateKey;
  forecast: ForecastResult;
  hasSampleData: boolean;
  moneySavedAll: number;
  onStartFresh: () => void;
  onAddStock: () => void;
  onLoadSample: () => void;
  onOpenCheck: (batchId: string) => void;
  onOpenAction: (batchId: string) => void;
  onOpenDispose: (batchId: string) => void;
  onOpenWaste: (batchId: string) => void;
  onOpenMessage: (batchId: string, audience: 'customer' | 'buyer') => void;
  onMovedToFront: (batchId: string) => void;
  onApplyOffer: (batchId: string, kind: 'discount' | 'bundle', percent: number) => void;
  onDonate: (batchId: string, qty: number) => void;
  onDispose: (batchId: string) => void;
  onWaste: (batchId: string, qty: number, reason: 'spoiled' | 'expired' | 'damaged' | 'count' | 'other') => void;
}) {
  const risks = forecast.risks;
  const hasStock = risks.length > 0;

  return (
    <>
      {hasSampleData && (
        <div className="banner" role="status">
          <div className="banner-icon">🧪</div>
          <div style={{ flex: 1 }}>
            <div className="banner-title">{S.today.sampleTitle}</div>
            <div className="banner-body">{S.today.sampleBody}</div>
            <div className="banner-actions">
              <button type="button" className="btn btn-secondary btn-small" onClick={onStartFresh}>
                {S.today.startFresh}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="summary-row">
        <div className="card summary-card at-risk">
          <div className="card-title">{S.today.moneyAtRisk}</div>
          <div className="card-value">{formatRand(forecast.totals.moneyAtRisk)}</div>
          <div className="card-sub">{S.today.moneyAtRiskCaption(forecast.totals.atRiskBatchCount)}</div>
        </div>
        <div className="card summary-card saved">
          <div className="card-title">{S.today.moneySaved}</div>
          <div className="card-value">{formatRand(moneySavedAll)}</div>
          <div className="card-sub">{S.today.moneySavedHint}</div>
        </div>
      </div>

      <div className="section-title">
        <span>{S.today.listTitle}</span>
        <span className="section-sub">{S.today.listSubtitle}</span>
      </div>

      {!hasStock && (
        <div className="empty-state">
          <Plus />
          <div className="empty-state-title">{S.today.emptyTitle}</div>
          <div className="empty-state-body">{S.today.emptyBody}</div>
          <button type="button" className="btn btn-primary" onClick={onAddStock} style={{ maxWidth: 240, margin: '0 auto' }}>
            {S.today.emptyAdd}
          </button>
          {!hasSampleData && (
            <button type="button" className="btn btn-secondary" onClick={onLoadSample} style={{ maxWidth: 240, margin: '12px auto 0' }}>
              {S.today.emptySample}
            </button>
          )}
        </div>
      )}

      {risks.map((risk) => {
        const stock = getProductStock(state, risk.product.id, today);
        const suggested = getSuggestedAction(risk, today);
        const safeToSell = risk.blocked ? false : (risk.pastBestBefore ? risk.batch.condition === 'good' : true);
        const isExpired = risk.expiredUseBy;
        const isSpoiled = risk.batch.condition === 'spoiled';

        return (
          <article key={risk.batch.id} className="batch-card" aria-label={`${risk.product.name} ${risk.batch.qtyRemaining} ${risk.product.unit}`}>
            <div className="batch-card-top">
              <div className="batch-emoji" aria-hidden="true">
                {risk.product.emoji}
              </div>
              <div className="batch-info">
                <div className="batch-name">
                  {risk.product.name}
                  {risk.batch.sample && <span className="chip" style={{ marginLeft: 8, padding: '2px 8px', fontSize: 10 }}>{S.common.sample}</span>}
                </div>
                <div className="batch-meta">
                  {formatQty(risk.batch.qtyRemaining, risk.product.unit)} left · {risk.rateSource === 'estimate' ? S.common.estimate : S.today.forecastBasis}
                </div>
                {risk.batch.movedToFrontAt && risk.batch.movedToFrontAt.startsWith(today) && (
                  <div className="batch-moved">{S.offer.movedBadge}</div>
                )}
              </div>
              <div className="batch-card-status">
                <span className={`status-pill status-${risk.status}`} aria-label={S.a11y.status(S.status[risk.status])}>
                  {risk.status === 'act' && <AlertTriangle size={14} />}
                  {risk.status === 'watch' && <Eye size={14} />}
                  {risk.status === 'ok' && <CheckCircle2 size={14} />}
                  {S.status[risk.status]}
                </span>
              </div>
              <button
                type="button"
                className="batch-more"
                onClick={() => {
                  if (risk.blocked) onOpenDispose(risk.batch.id);
                  else if (risk.batch.condition !== 'good') onOpenCheck(risk.batch.id);
                  else onOpenAction(risk.batch.id);
                }}
                aria-label={S.a11y.moreActions(risk.product.name, formatQty(risk.batch.qtyRemaining, risk.product.unit))}
              >
                <MoreHorizontal />
              </button>
            </div>

            <div className={`batch-expiry ${risk.rawDaysLeft <= 0 ? 'passed' : risk.daysLeft === 1 ? 'today' : ''}`}>
              {expiryLine(risk)}
            </div>

            <div className="batch-risk-line">
              {risk.atRiskQty > 0 ? (
                <>
                  <span className="risk-amount">{formatRand(risk.atRiskMoney)}</span> {S.today.atRiskLabel.toLowerCase()}
                  <span style={{ color: 'var(--muted)' }}> · {formatQty(risk.atRiskQty, risk.product.unit)}</span>
                </>
              ) : (
                <span style={{ color: 'var(--ok)', fontWeight: 700 }}>{S.today.okBadge}</span>
              )}
            </div>

            <div className="batch-reason">{forecastReason(risk)}</div>
            <div className="batch-basis">{forecastRateParts(risk).join(' · ')}</div>

            {risk.batch.offer && (
              <div className="batch-offer">
                <span>{offerLine(risk.batch.offer, risk.product.unit)}</span>
                <button type="button" onClick={() => onOpenMessage(risk.batch.id, 'customer')} aria-label={S.offer.advertiseAria(risk.product.name)}>
                  {S.offer.advertise}
                </button>
              </div>
            )}

            {risk.blocked && (
              <div className="batch-actions">
                <button type="button" className="btn btn-danger primary-action" onClick={() => onOpenDispose(risk.batch.id)}>
                  {S.actions.dispose}
                </button>
              </div>
            )}

            {!risk.blocked && risk.batch.condition !== 'good' && risk.atRiskQty > 0 && (
              <div className="batch-actions">
                <button type="button" className="btn btn-primary primary-action" onClick={() => onOpenCheck(risk.batch.id)}>
                  {S.actions.checkFirst}
                </button>
              </div>
            )}

            {!risk.blocked && risk.batch.condition === 'good' && risk.atRiskQty > 0 && (
              <div className="batch-actions">
                <button type="button" className="btn btn-primary primary-action" onClick={() => onOpenAction(risk.batch.id)}>
                  {actionLabel(suggested)}
                </button>
              </div>
            )}
          </article>
        );
      })}

      {hasStock && risks.every((risk) => risk.atRiskQty <= 0) && (
        <div className="card" style={{ marginTop: 8 }}>
          <div className="card-title">{S.today.okBadge}</div>
          <div className="card-sub">{S.sell.subtitle}</div>
        </div>
      )}
    </>
  );
}
