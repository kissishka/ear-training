/**
 * Streak tests.
 *
 * localDateString is a pure client-side helper; we test it directly here.
 * read/tickForToday are thin fetch wrappers — they exercise the in-memory
 * SQLite server installed by src/test-setup.ts, which also resets the DB
 * before each test.
 *
 * Required fixtures:
 *  ✓ Normal day rollover
 *  ✓ Skipped day (reset to 1)
 *  ✓ Same day (idempotent)
 *  ✓ DST spring-forward: US Eastern 2026-03-08 (23-hour day)
 *  ✓ DST fall-back:      US Eastern 2026-11-01 (25-hour day)
 *  ✓ Traveler scenario:  UTC+9 (Asia/Tokyo) → UTC-5 (America/New_York)
 */
import { describe, it, expect } from 'vitest';
import { read, tickForToday, localDateString } from '../../src/db/streak';

const TZ_ET = 'America/New_York';
const TZ_JP = 'Asia/Tokyo';

// ── localDateString ───────────────────────────────────────────────────────────

describe('localDateString()', () => {
  it('returns YYYY-MM-DD for a known UTC timestamp in America/New_York (EST)', () => {
    const ts = Date.UTC(2026, 0, 15, 12, 0, 0);
    expect(localDateString(ts, TZ_ET)).toBe('2026-01-15');
  });

  it('returns YYYY-MM-DD for a known UTC timestamp in Asia/Tokyo (JST UTC+9)', () => {
    const ts = Date.UTC(2026, 0, 15, 20, 0, 0);
    expect(localDateString(ts, TZ_JP)).toBe('2026-01-16');
  });

  it('midnight UTC is day-before in UTC-5', () => {
    const ts = Date.UTC(2026, 1, 1, 0, 0, 0);
    expect(localDateString(ts, TZ_ET)).toBe('2026-01-31');
  });
});

// ── read() ────────────────────────────────────────────────────────────────────

describe('read()', () => {
  it('returns null when no streak has been recorded yet', async () => {
    expect(await read()).toBeNull();
  });

  it('returns the streak record after tickForToday', async () => {
    const ts = Date.UTC(2026, 0, 1, 12, 0, 0);
    await tickForToday(ts, TZ_ET);
    const result = await read();
    expect(result).not.toBeNull();
    expect(result?.currentStreak).toBe(1);
  });
});

// ── tickForToday — core behaviour ─────────────────────────────────────────────

describe('tickForToday() — core behaviour', () => {
  it('first-ever practice sets streak to 1', async () => {
    const ts = Date.UTC(2026, 0, 1, 12, 0, 0);
    const result = await tickForToday(ts, TZ_ET);
    expect(result.currentStreak).toBe(1);
    expect(result.lastPracticeDay).toBe('2026-01-01');
  });

  it('practicing on the same local day is idempotent', async () => {
    const morning = Date.UTC(2026, 0, 5, 13, 0, 0);
    const evening = Date.UTC(2026, 0, 5, 22, 0, 0);
    await tickForToday(morning, TZ_ET);
    const result = await tickForToday(evening, TZ_ET);
    expect(result.currentStreak).toBe(1);
    expect(result.lastPracticeDay).toBe('2026-01-05');
  });

  it('consecutive days increment the streak', async () => {
    const day1 = Date.UTC(2026, 0, 1, 14, 0, 0);
    const day2 = Date.UTC(2026, 0, 2, 14, 0, 0);
    const day3 = Date.UTC(2026, 0, 3, 14, 0, 0);
    await tickForToday(day1, TZ_ET);
    await tickForToday(day2, TZ_ET);
    const result = await tickForToday(day3, TZ_ET);
    expect(result.currentStreak).toBe(3);
    expect(result.lastPracticeDay).toBe('2026-01-03');
  });

  it('skipping a day resets the streak to 1', async () => {
    const day1 = Date.UTC(2026, 0, 1, 14, 0, 0);
    const day3 = Date.UTC(2026, 0, 3, 14, 0, 0);
    await tickForToday(day1, TZ_ET);
    const result = await tickForToday(day3, TZ_ET);
    expect(result.currentStreak).toBe(1);
    expect(result.lastPracticeDay).toBe('2026-01-03');
  });

  it('skipping multiple days resets the streak to 1', async () => {
    const day1 = Date.UTC(2026, 0, 1, 14, 0, 0);
    const day7 = Date.UTC(2026, 0, 7, 14, 0, 0);
    await tickForToday(day1, TZ_ET);
    const result = await tickForToday(day7, TZ_ET);
    expect(result.currentStreak).toBe(1);
  });
});

// ── DST spring-forward (US Eastern 2026-03-08) ───────────────────────────────

describe('DST spring-forward (US Eastern 2026-03-08)', () => {
  it('streak increments across the spring-forward boundary', async () => {
    const mar7_11pm_est = Date.UTC(2026, 2, 8, 4, 0, 0);
    const mar8_11pm_edt = Date.UTC(2026, 2, 9, 3, 0, 0);

    expect(localDateString(mar7_11pm_est, TZ_ET)).toBe('2026-03-07');
    expect(localDateString(mar8_11pm_edt, TZ_ET)).toBe('2026-03-08');

    await tickForToday(mar7_11pm_est, TZ_ET);
    const result = await tickForToday(mar8_11pm_edt, TZ_ET);

    expect(result.currentStreak).toBe(2);
    expect(result.lastPracticeDay).toBe('2026-03-08');
  });

  it('streak resets if spring-forward day (March 8) is skipped', async () => {
    const mar7 = Date.UTC(2026, 2, 8, 4, 0, 0);
    const mar9 = Date.UTC(2026, 2, 10, 3, 0, 0);

    await tickForToday(mar7, TZ_ET);
    const result = await tickForToday(mar9, TZ_ET);

    expect(result.currentStreak).toBe(1);
  });
});

// ── DST fall-back (US Eastern 2026-11-01) ────────────────────────────────────

describe('DST fall-back (US Eastern 2026-11-01)', () => {
  it('streak increments across the fall-back boundary', async () => {
    const oct31_11pm_edt = Date.UTC(2026, 10, 1, 3, 0, 0);
    const nov1_11pm_est = Date.UTC(2026, 10, 2, 4, 0, 0);

    expect(localDateString(oct31_11pm_edt, TZ_ET)).toBe('2026-10-31');
    expect(localDateString(nov1_11pm_est, TZ_ET)).toBe('2026-11-01');

    await tickForToday(oct31_11pm_edt, TZ_ET);
    const result = await tickForToday(nov1_11pm_est, TZ_ET);

    expect(result.currentStreak).toBe(2);
    expect(result.lastPracticeDay).toBe('2026-11-01');
  });

  it('streak resets if fall-back day (Nov 1) is skipped', async () => {
    const oct31 = Date.UTC(2026, 10, 1, 3, 0, 0);
    const nov2 = Date.UTC(2026, 10, 2, 23, 0, 0);

    await tickForToday(oct31, TZ_ET);
    const result = await tickForToday(nov2, TZ_ET);

    expect(result.currentStreak).toBe(1);
  });

  it('practicing twice on the same 25-hour day is idempotent', async () => {
    const before = Date.UTC(2026, 10, 1, 5, 30, 0);
    const after = Date.UTC(2026, 10, 1, 6, 30, 0);

    expect(localDateString(before, TZ_ET)).toBe('2026-11-01');
    expect(localDateString(after, TZ_ET)).toBe('2026-11-01');

    await tickForToday(before, TZ_ET);
    const result = await tickForToday(after, TZ_ET);

    expect(result.currentStreak).toBe(1);
  });
});

// ── Traveler scenario: UTC+9 (Tokyo) → UTC-5 (New York) ──────────────────────

describe('traveler scenario (UTC+9 → UTC-5)', () => {
  it('streak increments when the second practice is on the following local day', async () => {
    const inTokyo = Date.UTC(2026, 0, 1, 0, 0, 0);
    const inNewYork = Date.UTC(2026, 0, 2, 23, 0, 0);

    await tickForToday(inTokyo, TZ_JP);
    const result = await tickForToday(inNewYork, TZ_ET);

    expect(result.currentStreak).toBe(2);
    expect(result.lastPracticeDay).toBe('2026-01-02');
  });

  it('streak resets if a local day is skipped after timezone change', async () => {
    const inTokyo = Date.UTC(2026, 0, 1, 0, 0, 0);
    const inNewYork = Date.UTC(2026, 0, 3, 23, 0, 0);

    await tickForToday(inTokyo, TZ_JP);
    const result = await tickForToday(inNewYork, TZ_ET);

    expect(result.currentStreak).toBe(1);
  });

  it('same local calendar day in both timezones is idempotent', async () => {
    const inTokyo = Date.UTC(2026, 0, 1, 0, 0, 0);
    const inNewYork = Date.UTC(2026, 0, 1, 23, 0, 0);

    await tickForToday(inTokyo, TZ_JP);
    const result = await tickForToday(inNewYork, TZ_ET);

    expect(result.currentStreak).toBe(1);
  });
});
