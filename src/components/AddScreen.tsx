import { useEffect, useMemo, useState } from 'react';
import { addDaysKey } from '../domain/dates';
import { getDailyRate } from '../domain/forecast';
import { UNITS } from '../domain/actions';
import { validateAddBatchInput } from '../domain/actions';
import type { AddBatchInput, AddBatchResult } from '../domain/actions';
import type { AppState, DateKey, Unit } from '../domain/types';
import { strings as S } from '../i18n/strings';
import {
  formatDateLong,
  formatQtyValue,
  perUnit,
} from '../i18n/format';

export function AddScreen({
  state,
  today,
  onSubmit,
}: {
  state: AppState;
  today: DateKey;
  onSubmit: (input: AddBatchInput) => AddBatchResult | null;
}) {
  const [productId, setProductId] = useState<string | null>(null);
  const [newProductName, setNewProductName] = useState('');
  const [newProductUnit, setNewProductUnit] = useState<Unit>('kg');
  const [newProductEstimate, setNewProductEstimate] = useState('5');
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [dateReceived, setDateReceived] = useState(today);
  const [expiryMode, setExpiryMode] = useState<'printed' | 'estimated'>('printed');
  const [dateType, setDateType] = useState<'best_before' | 'use_by'>('best_before');
  const [printedExpiryDate, setPrintedExpiryDate] = useState(today);
  const [shelfLifeDays, setShelfLifeDays] = useState('5');
  const [estimateUpdate, setEstimateUpdate] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const selectedProduct = state.products.find((product) => product.id === productId) ?? null;
  const unit = selectedProduct?.unit ?? newProductUnit;

  const history = selectedProduct ? getDailyRate(selectedProduct, state.sales, state.soldOutDays, today) : null;
  const showEstimateForExisting = !!selectedProduct && (history?.historyDays ?? 0) < 3;
  const showEstimate = !selectedProduct || showEstimateForExisting;

  useEffect(() => {
    setDateReceived(today);
    setPrintedExpiryDate(today);
  }, [today]);

  useEffect(() => {
    if (!selectedProduct) return;
    setDateType(selectedProduct.name.toLowerCase().includes('milk') ? 'use_by' : 'best_before');
    if ((history?.historyDays ?? 0) < 3) {
      setEstimateUpdate(String(selectedProduct.estimatedDailySales));
    } else {
      setEstimateUpdate('');
    }
  }, [selectedProduct?.id]);

  useEffect(() => {
    if (selectedProduct) return;
    if (newProductUnit === 'kg' || newProductUnit === 'g' || newProductUnit === 'bunch') {
      setExpiryMode('estimated');
      setShelfLifeDays('5');
    } else {
      setExpiryMode('printed');
    }
  }, [newProductUnit, selectedProduct]);

  const shelfLifePreview = useMemo(() => {
    const days = Number(shelfLifeDays);
    if (!Number.isInteger(days) || days < 1 || !dateReceived) return null;
    return formatDateLong(addDaysKey(dateReceived, days));
  }, [shelfLifeDays, dateReceived]);

  const belowCost =
    Number.isFinite(Number(unitCost)) &&
    Number.isFinite(Number(sellingPrice)) &&
    Number(unitCost) >= 0 &&
    Number(sellingPrice) > 0 &&
    Number(sellingPrice) < Number(unitCost);

  const errorMessages = errors.map((code) => S.add.errors[code] ?? code);

  function resetForm() {
    setProductId(null);
    setNewProductName('');
    setNewProductUnit('kg');
    setNewProductEstimate('5');
    setQty('');
    setUnitCost('');
    setSellingPrice('');
    setDateReceived(today);
    setExpiryMode('printed');
    setDateType('best_before');
    setPrintedExpiryDate(today);
    setShelfLifeDays('5');
    setEstimateUpdate('');
    setErrors([]);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const input: AddBatchInput = {
      productId: selectedProduct ? selectedProduct.id : null,
      newProduct: selectedProduct
        ? undefined
        : {
            name: newProductName.trim(),
            unit: newProductUnit,
            estimatedDailySales: Number(newProductEstimate),
          },
      qty: Number(qty),
      unitCost: Number(unitCost),
      sellingPrice: Number(sellingPrice),
      dateReceived,
      dateType,
      expirySource: expiryMode,
      printedExpiryDate: expiryMode === 'printed' ? printedExpiryDate : undefined,
      shelfLifeDays: expiryMode === 'estimated' ? Number(shelfLifeDays) : undefined,
      estimateUpdate: showEstimateForExisting && estimateUpdate !== '' ? Number(estimateUpdate) : undefined,
    };
    const validationErrors = validateAddBatchInput(state, input, today);
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;
    const result = onSubmit(input);
    if (result) resetForm();
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="section-title">
        <span>{S.add.title}</span>
      </div>
      <p className="card-sub" style={{ marginBottom: 16 }}>{S.add.subtitle}</p>

      <div className="form-section">
        <div className="form-section-title">{S.add.productSection}</div>
        <div className="chip-row" style={{ marginBottom: 12 }}>
          {state.products.map((product) => (
            <button
              key={product.id}
              type="button"
              className={`chip ${productId === product.id ? 'active' : ''}`}
              onClick={() => setProductId(product.id)}
            >
              {product.emoji} {product.name}
            </button>
          ))}
          <button
            type="button"
            className={`chip ${productId === null ? 'active' : ''}`}
            onClick={() => setProductId(null)}
          >
            {S.add.newProduct}
          </button>
        </div>

        {!selectedProduct && (
          <>
            <div className="field">
              <label htmlFor="product-name">{S.add.productName}</label>
              <input
                id="product-name"
                value={newProductName}
                onChange={(event) => setNewProductName(event.target.value)}
                placeholder={S.add.namePlaceholder}
              />
            </div>
            <div className="field">
              <label>{S.add.unitLabel}</label>
              <div className="toggle-group">
                {UNITS.map((candidate) => (
                  <button
                    key={candidate}
                    type="button"
                    className={`toggle-button ${newProductUnit === candidate ? 'active' : ''}`}
                    onClick={() => setNewProductUnit(candidate)}
                  >
                    {S.units[candidate].label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="form-section">
        <div className="form-section-title">{S.add.qtySection}</div>
        <div className="field">
          <label htmlFor="qty">{S.add.qtyLabel(unit)}</label>
          <input
            id="qty"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            value={qty}
            onChange={(event) => setQty(event.target.value)}
            placeholder="0"
          />
          <div className="quick-row">
            {[1, 5, 10, 25].map((value) => (
              <button key={value} type="button" className="quick-button" onClick={() => setQty(String(value))}>
                {value}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="cost">{S.add.costLabel(unit)}</label>
          <input
            id="cost"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={unitCost}
            onChange={(event) => setUnitCost(event.target.value)}
            placeholder="0.00"
          />
        </div>
        <div className="field">
          <label htmlFor="price">{S.add.priceLabel(unit)}</label>
          <input
            id="price"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={sellingPrice}
            onChange={(event) => setSellingPrice(event.target.value)}
            placeholder="0.00"
          />
          {belowCost && (
            <div className="hint" style={{ color: 'var(--danger)', fontWeight: 700 }}>
              {S.add.belowCostHint(formatQtyValue(Number(unitCost)), unit)}
            </div>
          )}
        </div>
      </div>

      <div className="form-section">
        <div className="form-section-title">{S.add.datesSection}</div>
        <div className="field">
          <label htmlFor="received">{S.add.dateReceived}</label>
          <input
            id="received"
            type="date"
            max={today}
            value={dateReceived}
            onChange={(event) => setDateReceived(event.target.value as DateKey)}
          />
        </div>
        <div className="field">
          <label>{S.add.dateOnPack}</label>
          <div className="toggle-group">
            <button
              type="button"
              className={`toggle-button ${expiryMode === 'printed' ? 'active' : ''}`}
              onClick={() => setExpiryMode('printed')}
            >
              {S.add.printedDate}
            </button>
            <button
              type="button"
              className={`toggle-button ${expiryMode === 'estimated' ? 'active' : ''}`}
              onClick={() => setExpiryMode('estimated')}
            >
              {S.add.shelfLife}
            </button>
          </div>
          <div className="hint">{expiryMode === 'printed' ? S.add.bestBeforeHelp : S.add.shelfLifeHelp}</div>
        </div>

        <div className="field">
          <label>{S.add.dateTypeLabel}</label>
          <div className="toggle-group">
            <button
              type="button"
              className={`toggle-button ${dateType === 'best_before' ? 'active' : ''}`}
              onClick={() => setDateType('best_before')}
            >
              {S.add.bestBefore}
            </button>
            <button
              type="button"
              className={`toggle-button ${dateType === 'use_by' ? 'active' : ''}`}
              onClick={() => setDateType('use_by')}
            >
              {S.add.useBy}
            </button>
          </div>
          <div className="hint">{dateType === 'best_before' ? S.add.bestBeforeHelp : S.add.useByHelp}</div>
        </div>

        {expiryMode === 'printed' ? (
          <div className="field">
            <label htmlFor="printed-expiry">{S.add.printedDateLabel(dateType === 'use_by' ? S.add.useBy : S.add.bestBefore)}</label>
            <input
              id="printed-expiry"
              type="date"
              min={dateReceived}
              value={printedExpiryDate}
              onChange={(event) => setPrintedExpiryDate(event.target.value as DateKey)}
            />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="shelf-life">{S.add.shelfLifeLabel}</label>
            <input
              id="shelf-life"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={shelfLifeDays}
              onChange={(event) => setShelfLifeDays(event.target.value)}
            />
            <div className="quick-row">
              {[2, 3, 5, 7, 14].map((value) => (
                <button key={value} type="button" className="quick-button" onClick={() => setShelfLifeDays(String(value))}>
                  {value}
                </button>
              ))}
            </div>
            {shelfLifePreview && (
              <div className="hint">
                {S.add.shelfLifePreview(dateType === 'use_by' ? S.add.useBy : S.add.bestBefore, shelfLifePreview)}
              </div>
            )}
          </div>
        )}
      </div>

      {showEstimate && (
        <div className="form-section">
          <div className="form-section-title">{S.add.estimateSection}</div>
          <div className="field">
            <label htmlFor="estimate">{S.add.estimateLabel(unit)}</label>
            <input
              id="estimate"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.1"
              value={selectedProduct ? estimateUpdate : newProductEstimate}
              onChange={(event) => (selectedProduct ? setEstimateUpdate(event.target.value) : setNewProductEstimate(event.target.value))}
              placeholder="1"
            />
            <div className="quick-row">
              {[1, 2, 5, 10].map((value) => (
                <button
                  key={value}
                  type="button"
                  className="quick-button"
                  onClick={() => (selectedProduct ? setEstimateUpdate(String(value)) : setNewProductEstimate(String(value)))}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="hint">
              {selectedProduct ? S.add.estimateShortHelp : S.add.estimateNewHelp}
            </div>
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="error-box" role="alert">
          {S.add.errorTitle}
          <ul>
            {errorMessages.map((message, index) => (
              <li key={`${message}-${index}`}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <button type="submit" className="btn btn-primary">
        {S.add.submit}
      </button>
      <div style={{ height: 8 }} />
    </form>
  );
}

