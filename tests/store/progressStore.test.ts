/**
 * tests/store/progressStore.test.ts
 *
 * Unit tests for the progressStore Zustand slice (Phase 8 / Task #12).
 *
 * Covers:
 *  - load() hydrates recentAttempts from IndexedDB (AC-5)
 *  - load() hydrates streak from IndexedDB (AC-6)
 *  - load() is idempotent (second call is a no-op)
 *  - recentAttempts are ordered newest-first
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { append } from '../../src/db/attempts';
import { tickForToday } from '../../src/db/streak';
import { useProgressStore } from '../../src/store/progressStore';
import type { Attempt } from '../../src/types/attempt';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAttempt(overrides: Partial<Attempt> & { id: string }): Attempt {
  return {
    recipeId: 'recipe-1',
    mode: 'dictation',
    answerInterface: 'piano',
    melody: [],
    answer: null,
    score: 1,
    startedAt: 1_000,
    completedAt: 2_000,
    ...overrides,
  };
}

beforeEach(() => {
  // Fresh DB is provided by src/test-setup.ts global beforeEach.
  useProgressStore.setState({ recentAttempts: [], streak: null, loaded: false });
});

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

describe('progressStore — initial state', () => {
  it('loaded is false before load()', () => {
    expect(useProgressStore.getState().loaded).toBe(false);
  });

  it('recentAttempts is empty before load()', () => {
    expect(useProgressStore.getState().recentAttempts).toEqual([]);
  });

  it('streak is null before load()', () => {
    expect(useProgressStore.getState().streak).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// load() — attempts (AC-5)
// ---------------------------------------------------------------------------

describe('progressStore.load() — recentAttempts (AC-5)', () => {
  it('sets loaded to true', async () => {
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().loaded).toBe(true);
  });

  it('returns empty array when no attempts exist', async () => {
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().recentAttempts).toEqual([]);
  });

  it('populates recentAttempts from IndexedDB', async () => {
    await append(makeAttempt({ id: 'a1', completedAt: 1_000 }));
    await append(makeAttempt({ id: 'a2', completedAt: 2_000 }));
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().recentAttempts).toHaveLength(2);
  });

  it('recentAttempts are ordered newest-first', async () => {
    await append(makeAttempt({ id: 'a1', completedAt: 1_000 }));
    await append(makeAttempt({ id: 'a3', completedAt: 3_000 }));
    await append(makeAttempt({ id: 'a2', completedAt: 2_000 }));
    await useProgressStore.getState().load();
    const ids = useProgressStore.getState().recentAttempts.map((a) => a.id);
    expect(ids).toEqual(['a3', 'a2', 'a1']);
  });

  it('caps recentAttempts at 50', async () => {
    for (let i = 0; i < 60; i++) {
      await append(makeAttempt({ id: `a${i}`, completedAt: i * 1_000 }));
    }
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().recentAttempts).toHaveLength(50);
  });
});

// ---------------------------------------------------------------------------
// load() — streak (AC-6)
// ---------------------------------------------------------------------------

describe('progressStore.load() — streak (AC-6)', () => {
  it('streak is null when no practice recorded', async () => {
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().streak).toBeNull();
  });

  it('populates streak after tickForToday', async () => {
    await tickForToday(Date.UTC(2026, 0, 1, 12, 0, 0));
    await useProgressStore.getState().load();
    const streak = useProgressStore.getState().streak;
    expect(streak).not.toBeNull();
    expect(streak?.currentStreak).toBe(1);
    expect(streak?.lastPracticeDay).toBe('2026-01-01');
  });

  it('reflects a multi-day streak', async () => {
    await tickForToday(Date.UTC(2026, 0, 1, 12, 0, 0));
    await tickForToday(Date.UTC(2026, 0, 2, 12, 0, 0));
    await tickForToday(Date.UTC(2026, 0, 3, 12, 0, 0));
    await useProgressStore.getState().load();
    expect(useProgressStore.getState().streak?.currentStreak).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// load() — idempotent
// ---------------------------------------------------------------------------

describe('progressStore.load() — idempotent', () => {
  it('second call does not re-fetch from DB', async () => {
    await append(makeAttempt({ id: 'a1', completedAt: 1_000 }));
    await useProgressStore.getState().load(); // first load: sees 1 attempt

    // Add more data after first load — should NOT appear after second call
    await append(makeAttempt({ id: 'a2', completedAt: 2_000 }));
    await useProgressStore.getState().load(); // idempotent — no-op

    expect(useProgressStore.getState().recentAttempts).toHaveLength(1);
  });
});
