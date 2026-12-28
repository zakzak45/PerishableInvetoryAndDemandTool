import type { DateKey } from './types';

const pad = (value: number) => String(value).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. Never use toISOString() for date keys: it shifts across midnight. */
export function toDateKey(date: Date): DateKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local midday avoids daylight-saving edges when adding days. */
export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDaysKey(key: DateKey, days: number): DateKey {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/** Whole calendar days from `from` to `to`. Positive when `to` is later. */
export function daysBetweenKeys(from: DateKey, to: DateKey): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Milestone timestamp at local midday on a date key. Used for offline sample history. */
export function localNoonIso(key: DateKey, hour = 12): string {
  const date = fromDateKey(key);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}
