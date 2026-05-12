/**
 * Progress Zustand store — Phase 8 (Task #12).
 *
 * Read-side hydration for the history view (AC-5) and streak badge (AC-6).
 *
 * Deliberately minimal — no aggregations, no mastery analysis (post-MVP).
 * Holds the 50 most-recent attempts (newest-first) and the current streak.
 *
 * `load()` is idempotent: the first call reads from IndexedDB and sets
 * `loaded = true`; subsequent calls are no-ops. Reset `loaded` in tests
 * via `useProgressStore.setState({ ..., loaded: false })`.
 */

import { create } from 'zustand';
import * as attemptsDAO from '../db/attempts';
import { read as readStreak } from '../db/streak';
import type { Attempt } from '../types/attempt';
import type { StreakRecord } from '../db/streak';

// ---------------------------------------------------------------------------
// State shape
// ---------------------------------------------------------------------------

interface ProgressState {
  /** 50 most-recent attempts, newest-first. */
  recentAttempts: Attempt[];
  /** Current streak record, or null if no practice has been recorded. */
  streak: StreakRecord | null;
  /** True once the initial DB load has completed. */
  loaded: boolean;

  /**
   * Hydrate the store from IndexedDB.
   * Idempotent — skips the DB read if `loaded` is already true.
   */
  load: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useProgressStore = create<ProgressState>((set, get) => ({
  recentAttempts: [],
  streak: null,
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    const [recentAttempts, streak] = await Promise.all([
      attemptsDAO.listRecent(50),
      readStreak(),
    ]);
    set({ recentAttempts, streak, loaded: true });
  },
}));
