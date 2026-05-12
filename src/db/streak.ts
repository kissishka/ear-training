import { handle401 } from './fetchUtils';

export interface StreakRecord {
  currentStreak: number;
  /** 'YYYY-MM-DD' in the device's local timezone (or `timeZone` when injected). */
  lastPracticeDay: string;
}

/**
 * Compute a 'YYYY-MM-DD' string for `now` (ms epoch) in the given timezone.
 * Stays client-side because the server has no notion of the user's TZ.
 */
export function localDateString(now: number, timeZone?: string): string {
  const fmt = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(timeZone !== undefined ? { timeZone } : {}),
  });
  const parts = fmt.formatToParts(new Date(now));
  const get = (type: string): string =>
    parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export async function read(): Promise<StreakRecord | null> {
  const res = await fetch('/api/streak', { credentials: 'include' });
  if (!res.ok) { handle401(res); throw new Error(`read streak failed: ${res.status}`); }
  return res.json();
}

/**
 * Compute today's local-calendar date and ask the server to tick the streak.
 * The server applies the "consecutive day vs. reset" rule and returns the
 * updated record. `timeZone` is for tests — production callers omit it.
 */
export async function tickForToday(
  now: number,
  timeZone?: string,
): Promise<StreakRecord> {
  const today = localDateString(now, timeZone);
  const res = await fetch('/api/streak/tick', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ today }),
    credentials: 'include',
  });
  if (!res.ok) { handle401(res); throw new Error(`tickForToday failed: ${res.status}`); }
  return res.json();
}
