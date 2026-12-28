import { STATE_VERSION, type AppState } from './types';

export const STORAGE_KEY = 'freshfirst.v1';

function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AppState>;
  return (
    candidate.version === STATE_VERSION &&
    typeof candidate.seeded === 'boolean' &&
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.batches) &&
    Array.isArray(candidate.sales) &&
    Array.isArray(candidate.waste) &&
    Array.isArray(candidate.donations) &&
    !!candidate.soldOutDays &&
    typeof candidate.soldOutDays === 'object'
  );
}

/** Read saved data from this device. Returns null when nothing valid is stored. */
export function loadState(): AppState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isAppState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Write to this device. Returns false if storage is full or blocked (the app still works in memory). */
export function saveState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
