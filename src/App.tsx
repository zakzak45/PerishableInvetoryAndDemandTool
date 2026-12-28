import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, Home, MoreHorizontal, Plus, ShoppingCart } from 'lucide-react';
import { createEmptyState, createSampleState, EMPTY_STATE } from './domain/sample';
import { loadState, saveState } from './domain/storage';
import { evaluateStock, getProductRisks, getProductStock } from './domain/forecast';
import {
  addBatch,
  applyCondition,
  applyOffer,
  disposeBatch,
  markMovedToFront,
  reconcileEndOfDay,
  recordDonation,
  recordSale,
  recordWaste,
  sumMoneySaved,
  sumSalesTotal,
  validateAddBatchInput,
} from './domain/actions';
import type { AddBatchInput, AddBatchResult } from './domain/actions';
import type { AppState, DateKey, WasteReason } from './domain/types';
import { buildSurplusMessage } from './domain/messages';
import { useTodayKey } from './hooks/useTodayKey';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { strings as S } from './i18n/strings';
import {
  actionLabel,
  expiryLine,
  forecastRateParts,
  forecastReason,
  formatQty,
  formatQtyValue,
  formatRand,
  formatTime,
  offerLine,
  suggestedFor,
  todayKey,
} from './i18n/format';
import { Toast } from './components/Toast';
import { Sheet } from './components/Sheet';
import { BottomNav } from './components/BottomNav';
import { TodayScreen } from './components/TodayScreen';
import { SellScreen } from './components/SellScreen';
import { AddScreen } from './components/AddScreen';
import { CountScreen } from './components/CountScreen';
import { MoreScreen } from './components/MoreScreen';
import { CheckSheet } from './components/CheckSheet';
import { ActionSheet } from './components/ActionSheet';
import { DisposeSheet } from './components/DisposeSheet';
import { WasteSheet } from './components/WasteSheet';
import { MessageSheet } from './components/MessageSheet';
import { SellOtherSheet } from './components/SellOtherSheet';
import { ConfirmSheet } from './components/ConfirmSheet';

type Tab = 'today' | 'sell' | 'add' | 'count' | 'more';
type SheetState =
  | { type: 'check'; batchId: string }
  | { type: 'action'; batchId: string }
  | { type: 'dispose'; batchId: string }
  | { type: 'waste'; batchId: string }
  | { type: 'message'; batchId: string; audience: 'customer' | 'buyer' }
  | { type: 'sellOther'; productId: string }
  | { type: 'confirm'; title: string; body: string; confirmLabel: string; onConfirm: () => void };

type ToastState = { message: string; tone: 'success' | 'error' | 'info' };
type ToastStateOrNull = ToastState | null;

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    const saved = loadState();
    if (saved) return saved;
    return createSampleState(new Date());
  });
  const [tab, setTab] = useState<Tab>('today');
  const [today, setToday] = useState<DateKey>(() => todayKey());
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [toast, setToast] = useState<ToastStateOrNull>(null);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const storageWarned = useRef(false);

  const todayKeyLive = useTodayKey();
  const install = useInstallPrompt();
  const [online, setOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    setToday(todayKeyLive);
  }, [todayKeyLive]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const ok = saveState(state);
    if (!ok && !storageWarned.current) {
      storageWarned.current = true;
      setStorageBlocked(true);
      showToast(S.toasts.storageBlocked, 'error');
    }
  }, [state]);

  useEffect(() => {
    if (!sheet) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheet(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sheet]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tab]);

  const forecast = useMemo(() => evaluateStock(state, today), [state, today]);
  const hasSampleData = useMemo(
    () =>
      state.products.some((product) => product.sample) ||
      state.batches.some((batch) => batch.sample) ||
      state.sales.some((sale) => sale.sample),
    [state],
  );
  const hasData = state.products.length > 0 || state.batches.length > 0 || state.sales.length > 0;

  function showToast(message: string, tone: ToastState['tone'] = 'info') {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }

  function openSheet(next: SheetState) {
    setSheet(next);
  }

  function closeSheet() {
    setSheet(null);
  }

  function mutateState(mutator: (current: AppState) => AppState, successMessage?: string, tone: ToastState['tone'] = 'success') {
    setState((current) => {
      const next = mutator(current);
      if (successMessage) showToast(successMessage, tone);
      return next;
    });
  }

  function handleRecordSale(productId: string, qty: number) {
    const product = state.products.find((item) => item.id === productId);
    if (!product) return;
    const stock = getProductStock(state, productId, today);
    const result = recordSale(state, productId, qty, new Date());
    if (result.error || !result.sale) {
      showToast(S.sellOther.invalid(formatQty(stock.sellableQty, product.unit)), 'error');
      return;
    }
    const saved = sumMoneySaved([result.sale]);
    setState(result.state);
    if (saved > 0) {
      showToast(S.toasts.soldSaved(formatQty(qty, product.unit), formatRand(result.sale.total), formatRand(saved)), 'success');
    } else {
      showToast(S.toasts.sold(formatQty(qty, product.unit), formatRand(result.sale.total)), 'success');
    }
  }

  function handleCondition(batchId: string, condition: 'good' | 'spoiled') {
    const next = applyCondition(state, batchId, condition, new Date());
    setState(next);
    showToast(condition === 'good' ? S.toasts.conditionGood : S.toasts.conditionSpoiled, 'success');
    closeSheet();
  }

  function handleApplyOffer(batchId: string, kind: 'discount' | 'bundle', percent: number) {
    try {
      const result = applyOffer(state, batchId, kind, percent, new Date());
      setState(result.state);
      const batch = result.state.batches.find((item) => item.id === batchId);
      const unit = batch?.unit ?? 'kg';
      if (kind === 'discount') {
        showToast(S.toasts.discountApplied(result.offer.percent, formatRand(result.offer.price), unit), 'success');
      } else {
        showToast(S.toasts.bundleApplied(result.offer.percent, formatRand(result.offer.price), unit), 'success');
      }
    } catch {
      showToast(S.toasts.storageBlocked, 'error');
    }
  }

  function handleMovedToFront(batchId: string) {
    const next = markMovedToFront(state, batchId, new Date());
    setState(next);
    showToast(S.toasts.movedFront, 'success');
  }

  function handleDonation(batchId: string, qty: number) {
    try {
      const batch = state.batches.find((item) => item.id === batchId);
      if (!batch) return;
      const result = recordDonation(state, batchId, qty, new Date());
      setState(result.state);
      showToast(S.toasts.donationRecorded(formatQty(qty, batch.unit)), 'success');
      closeSheet();
    } catch {
      showToast(S.toasts.storageBlocked, 'error');
    }
  }

  function handleDispose(batchId: string) {
    const batch = state.batches.find((item) => item.id === batchId);
    if (!batch) return;
    const reason = batch.dateType === 'use_by' && batch.expiryDate < today ? 'expired' : 'spoiled';
    const result = disposeBatch(state, batchId, reason, new Date());
    setState(result.state);
    showToast(S.toasts.disposed(formatQty(batch.qtyRemaining, batch.unit)), 'success');
    closeSheet();
  }

  function handleWaste(batchId: string, qty: number, reason: WasteReason) {
    const batch = state.batches.find((item) => item.id === batchId);
    if (!batch) return;
    try {
      const result = recordWaste(state, batchId, qty, reason, new Date());
      setState(result.state);
      showToast(S.toasts.wasteRecorded(formatQty(qty, batch.unit)), 'success');
      closeSheet();
    } catch {
      showToast(S.toasts.storageBlocked, 'error');
    }
  }

  function handleEndOfDay(counts: Record<string, number>) {
    const result = reconcileEndOfDay(state, counts, new Date());
    setState(result.state);
    const parts = [S.count.saved];
    for (const waste of result.shortages) {
      const product = state.products.find((item) => item.id === waste.productId);
      if (product) parts.push(S.count.savedShortage(product.name, formatQty(waste.qty, product.unit)));
    }
    for (const surplus of result.surpluses) {
      const product = state.products.find((item) => item.id === surplus.productId);
      if (product) parts.push(S.count.savedSurplus(product.name, formatQty(surplus.qty, product.unit)));
    }
    showToast(parts.join(' '), 'success');
  }

  function handleAddBatch(input: AddBatchInput): AddBatchResult | null {
    const errors = validateAddBatchInput(state, input, today);
    if (errors.length > 0) return null;
    const result = addBatch(state, input, new Date());
    setState(result.state);
    showToast(S.toasts.batchAdded(result.product.name, formatQty(result.batch.qtyReceived, result.product.unit)), 'success');
    setTab('today');
    return result;
  }

  function handleStartFresh() {
    openSheet({
      type: 'confirm',
      title: S.more.confirmStartTitle,
      body: S.more.confirmStartBody,
      confirmLabel: S.more.confirmErase,
      onConfirm: () => {
        setState(createEmptyState());
        showToast(S.toasts.freshStarted, 'success');
        closeSheet();
      },
    });
  }

  function handleEraseAll() {
    openSheet({
      type: 'confirm',
      title: S.more.confirmEraseTitle,
      body: S.more.confirmEraseBody,
      confirmLabel: S.more.confirmEraseButton,
      onConfirm: () => {
        setState(createEmptyState());
        showToast(S.toasts.dataErased, 'success');
        closeSheet();
      },
    });
  }

  function handleLoadSample() {
    setState(createSampleState(new Date()));
    showToast(S.toasts.sampleLoaded, 'success');
  }

  const moneySavedAll = sumMoneySaved(state.sales);
  const moneySavedToday = sumMoneySaved(state.sales, today);
  const salesTodayTotal = sumSalesTotal(state.sales, today);

  const riskByBatch = useMemo(() => new Map(forecast.risks.map((risk) => [risk.batch.id, risk])), [forecast]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-row">
          <div className="brand">
            <div className="brand-mark">F</div>
            <div>
              <div className="brand-name">{S.app.name}</div>
              <div className="brand-tagline">{S.app.tagline}</div>
            </div>
          </div>
          <div className="header-actions">
            {!online && (
              <span className="chip" title={S.more.offline} style={{ padding: '6px 10px' }}>
                {S.more.offline}
              </span>
            )}
            <button
              type="button"
              className="icon-button"
              onClick={() => setTab('more')}
              aria-label={S.a11y.openMenu}
            >
              <MoreHorizontal />
            </button>
          </div>
        </div>
      </header>

      <main className="screen">
        {tab === 'today' && (
          <TodayScreen
            state={state}
            today={today}
            forecast={forecast}
            hasSampleData={hasSampleData}
            moneySavedAll={moneySavedAll}
            onStartFresh={handleStartFresh}
            onAddStock={() => setTab('add')}
            onLoadSample={handleLoadSample}
            onOpenCheck={(batchId) => openSheet({ type: 'check', batchId })}
            onOpenAction={(batchId) => openSheet({ type: 'action', batchId })}
            onOpenDispose={(batchId) => openSheet({ type: 'dispose', batchId })}
            onOpenWaste={(batchId) => openSheet({ type: 'waste', batchId })}
            onOpenMessage={(batchId, audience) => openSheet({ type: 'message', batchId, audience })}
            onMovedToFront={handleMovedToFront}
            onApplyOffer={handleApplyOffer}
            onDonate={handleDonation}
            onDispose={handleDispose}
            onWaste={handleWaste}
          />
        )}
        {tab === 'sell' && (
          <SellScreen
            state={state}
            today={today}
            forecast={forecast}
            onRecordSale={handleRecordSale}
            onOpenSellOther={(productId) => openSheet({ type: 'sellOther', productId })}
          />
        )}
        {tab === 'add' && (
          <AddScreen state={state} today={today} onSubmit={handleAddBatch} />
        )}
        {tab === 'count' && (
          <CountScreen state={state} today={today} onSave={handleEndOfDay} />
        )}
        {tab === 'more' && (
          <MoreScreen
            state={state}
            today={today}
            hasSampleData={hasSampleData}
            hasData={hasData}
            online={online}
            install={install}
            moneySavedAll={moneySavedAll}
            moneySavedToday={moneySavedToday}
            salesTodayTotal={salesTodayTotal}
            onStartFresh={handleStartFresh}
            onEraseAll={handleEraseAll}
            onLoadSample={handleLoadSample}
          />
        )}
      </main>

      <BottomNav tab={tab} onChange={setTab} />

      {toast && <Toast message={toast.message} tone={toast!.tone} onClose={() => setToast(null)} />}

      {sheet?.type === 'check' && (
        <Sheet open onClose={closeSheet} title={S.check.title}>
          <CheckSheet
            state={state}
            today={today}
            batchId={sheet.batchId}
            onGood={() => handleCondition(sheet.batchId, 'good')}
            onSpoiled={() => handleCondition(sheet.batchId, 'spoiled')}
            onClose={closeSheet}
          />
        </Sheet>
      )}

      {sheet?.type === 'action' && (
        <Sheet open onClose={closeSheet} title={S.actionSheet.title}>
          <ActionSheet
            state={state}
            today={today}
            batchId={sheet.batchId}
            forecast={forecast}
            riskByBatch={riskByBatch}
            onApplyOffer={handleApplyOffer}
            onMovedToFront={handleMovedToFront}
            onDonate={handleDonation}
            onOpenWaste={(batchId) => openSheet({ type: 'waste', batchId })}
            onOpenMessage={(batchId, audience) => openSheet({ type: 'message', batchId, audience })}
            onClose={closeSheet}
          />
        </Sheet>
      )}

      {sheet?.type === 'dispose' && (
        <Sheet open onClose={closeSheet} title={S.dispose.title}>
          <DisposeSheet
            state={state}
            today={today}
            batchId={sheet.batchId}
            onDispose={() => handleDispose(sheet.batchId)}
            onClose={closeSheet}
          />
        </Sheet>
      )}

      {sheet?.type === 'waste' && (
        <Sheet open onClose={closeSheet} title={S.waste.title}>
          <WasteSheet
            state={state}
            today={today}
            batchId={sheet.batchId}
            onWaste={handleWaste}
            onClose={closeSheet}
          />
        </Sheet>
      )}

      {sheet?.type === 'message' && (
        <Sheet open onClose={closeSheet} title={S.message.title}>
          <MessageSheet
            state={state}
            today={today}
            batchId={sheet.batchId}
            audience={sheet.audience}
            riskByBatch={riskByBatch}
            onClose={closeSheet}
          />
        </Sheet>
      )}

      {sheet?.type === 'sellOther' && (
        <Sheet open onClose={closeSheet} title={S.sellOther.title(state.products.find((product) => product.id === sheet.productId)?.name ?? '')}>
          <SellOtherSheet
            state={state}
            today={today}
            productId={sheet.productId}
            onRecordSale={handleRecordSale}
            onClose={closeSheet}
          />
        </Sheet>
      )}

      {sheet?.type === 'confirm' && (
        <Sheet open onClose={closeSheet} title={sheet.title}>
          <ConfirmSheet
            title={sheet.title}
            body={sheet.body}
            confirmLabel={sheet.confirmLabel}
            onConfirm={sheet.onConfirm}
            onCancel={closeSheet}
          />
        </Sheet>
      )}
    </div>
  );
}
