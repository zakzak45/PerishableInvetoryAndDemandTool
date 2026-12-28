import { useEffect, useState } from 'react';
import { toDateKey } from '../domain/dates';

export function useTodayKey(): string {
  const [key, setKey] = useState(() => toDateKey(new Date()));

  useEffect(() => {
    let timeoutId: number | null = null;
    const schedule = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
      const wait = nextMidnight.getTime() - now.getTime();
      timeoutId = window.setTimeout(() => {
        setKey(toDateKey(new Date()));
        schedule();
      }, wait);
    };
    schedule();
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, []);

  return key;
}
