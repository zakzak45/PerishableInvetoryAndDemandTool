import { Download, Package, RefreshCw } from 'lucide-react';
import type { AppState, DateKey } from '../domain/types';
import { getProductStock } from '../domain/forecast';
import { sumMoneySaved, sumSalesTotal } from '../domain/actions';
import type { InstallPrompt } from '../hooks/useInstallPrompt';
import { strings as S } from '../i18n/strings';
import { formatQty, formatQtyValue, formatRand } from '../i18n/format';

export function MoreScreen({
  state,
  today,
  hasSampleData,
  hasData,
  online,
  install,
  moneySavedAll,
  moneySavedToday,
  salesTodayTotal,
  onStartFresh,
  onEraseAll,
  onLoadSample,
}: {
  state: AppState;
  today: DateKey;
  hasSampleData: boolean;
  hasData: boolean;
  online: boolean;
  install: InstallPrompt;
  moneySavedAll: number;
  moneySavedToday: number;
  salesTodayTotal: number;
  onStartFresh: () => void;
  onEraseAll: () => void;
  onLoadSample: () => void;
}) {
  const todaySales = state.sales.filter((sale) => sale.date === today);
  const todayWaste = state.waste.filter((waste) => waste.date === today);
  const todayDonations = state.donations.filter((donation) => donation.date === today);

  const activityLines: Array<{ key: string; type: 'sale' | 'waste' | 'donation'; text: string }> = [];
  for (const sale of todaySales) {
    for (const line of sale.lines) {
      const product = state.products.find((item) => item.id === line.productId);
      if (!product) continue;
      activityLines.push({
        key: `sale-${sale.id}-${line.batchId ?? 'none'}`,
        type: 'sale',
        text: S.more.saleLine(formatQtyValue(line.qty), product.name, formatRand(line.paidPrice * line.qty)),
      });
    }
  }
  for (const waste of todayWaste) {
    const product = state.products.find((item) => item.id === waste.productId);
    if (!product) continue;
    activityLines.push({
      key: `waste-${waste.id}`,
      type: 'waste',
      text: S.more.wasteLine(formatQtyValue(waste.qty), product.name, S.waste.reasons[waste.reason as keyof typeof S.waste.reasons] ?? waste.reason),
    });
  }
  for (const donation of todayDonations) {
    const product = state.products.find((item) => item.id === donation.productId);
    if (!product) continue;
    activityLines.push({
      key: `donation-${donation.id}`,
      type: 'donation',
      text: S.more.donationLine(formatQtyValue(donation.qty), product.name),
    });
  }

  return (
    <>
      <div className="card">
        <div className="card-title">{online ? S.more.online : S.more.offline}</div>
        <div className="card-sub">{S.more.offlineBody}</div>
        <div className="card-sub" style={{ marginTop: 6 }}>{S.more.savedLocally}</div>
        <div style={{ marginTop: 12 }}>
          {install.installed ? (
            <div className="chip active">{S.more.installed}</div>
          ) : install.canInstall ? (
            <button type="button" className="btn btn-primary" onClick={() => install.promptInstall()}>
              <Download size={18} /> {S.more.install}
            </button>
          ) : (
            <div className="card-sub">{S.more.installHint}</div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">{S.more.activityTitle}</div>
        <div className="card-sub" style={{ marginBottom: 8 }}>
          {S.more.salesToday}: {formatRand(salesTodayTotal)} · {S.more.wasteToday}: {todayWaste.length} · {S.more.donationsToday}: {todayDonations.length} · {S.more.moneySavedToday}: {formatRand(moneySavedToday)}
        </div>
        {activityLines.length === 0 ? (
          <div className="card-sub">{S.more.noActivity}</div>
        ) : (
          activityLines.slice(0, 8).map((line) => (
            <div key={line.key} className="activity-line">
              <span className={`activity-dot ${line.type === 'sale' ? 'sale' : line.type === 'waste' ? 'waste' : 'donation'}`} />
              <span>{line.text}</span>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <div className="card-title">{hasSampleData ? S.more.demoActive : S.more.demoTitle}</div>
        <div className="card-sub">{hasSampleData ? S.more.demoBody : S.more.yourDataBody}</div>
        <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
          {hasSampleData ? (
            <button type="button" className="btn btn-danger" onClick={onStartFresh}>
              {S.more.startFresh}
            </button>
          ) : hasData ? (
            <button type="button" className="btn btn-danger" onClick={onEraseAll}>
              {S.more.eraseAll}
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
              {S.more.loadSample}
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">{S.more.helpTitle}</div>
        <ul style={{ margin: '8px 0 0 18px', padding: 0, color: 'var(--ink-soft)', fontSize: 13, lineHeight: 1.5 }}>
          {S.more.help.map((line, index) => (
            <li key={index} style={{ marginBottom: 6 }}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="card-sub" style={{ textAlign: 'center', marginTop: 12 }}>{S.app.demoFooter}</div>
    </>
  );
}
