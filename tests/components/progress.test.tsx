/**
 * tests/components/progress.test.tsx
 *
 * Component tests for StreakBadge and HistoryPage (Phase 8 / Task #12).
 *
 * State is seeded directly via useProgressStore.setState() — no DB involved.
 *
 * Covers:
 *  AC-5: HistoryPage renders attempt list when attempts exist
 *  AC-5: HistoryPage renders empty-state message when no attempts
 *  AC-6: StreakBadge shows streak count when streak is active
 *  AC-6: StreakBadge renders nothing when streak is 0
 */

import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { useProgressStore } from '../../src/store/progressStore';
import StreakBadge from '../../src/components/StreakBadge';
import HistoryPage from '../../src/routes/HistoryPage';
import type { Attempt } from '../../src/types/attempt';

// Ensure DOM is cleaned up between tests (required when Vitest globals are off)
afterEach(cleanup);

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
    completedAt: Date.UTC(2026, 0, 15, 12, 0, 0), // 2026-01-15
    ...overrides,
  };
}

function seedStore(overrides: Partial<Parameters<typeof useProgressStore.setState>[0]> = {}) {
  useProgressStore.setState({
    recentAttempts: [],
    streak: null,
    loaded: true, // prevents load() from touching IndexedDB in these tests
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// StreakBadge — AC-6
// ---------------------------------------------------------------------------

describe('StreakBadge — AC-6 streak visible', () => {
  it('renders streak count when currentStreak > 0', () => {
    seedStore({ streak: { currentStreak: 7, lastPracticeDay: '2026-01-15' } });
    render(<StreakBadge />);
    const badge = screen.getByText(/7-day streak/i);
    expect(badge).toBeTruthy();
  });

  it('has accessible aria-label with streak count', () => {
    seedStore({ streak: { currentStreak: 3, lastPracticeDay: '2026-01-15' } });
    render(<StreakBadge />);
    expect(screen.getByLabelText(/3-day streak/i)).toBeTruthy();
  });

  it('renders nothing when streak is null', () => {
    seedStore({ streak: null });
    const { container } = render(<StreakBadge />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when currentStreak is 0', () => {
    seedStore({ streak: { currentStreak: 0, lastPracticeDay: '' } });
    const { container } = render(<StreakBadge />);
    expect(container.firstChild).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// HistoryPage — AC-5
// ---------------------------------------------------------------------------

describe('HistoryPage — AC-5 history view renders', () => {
  it('shows heading "History"', () => {
    seedStore();
    render(<HistoryPage />);
    expect(screen.getByRole('heading', { name: /history/i })).toBeTruthy();
  });

  it('shows empty-state message when no attempts', () => {
    seedStore({ recentAttempts: [] });
    render(<HistoryPage />);
    expect(screen.getByText(/no attempts yet/i)).toBeTruthy();
  });

  it('renders a list item for each attempt', () => {
    seedStore({
      recentAttempts: [
        makeAttempt({ id: 'a1', completedAt: Date.UTC(2026, 0, 15, 12, 0, 0) }),
        makeAttempt({ id: 'a2', completedAt: Date.UTC(2026, 0, 14, 12, 0, 0) }),
      ],
    });
    render(<HistoryPage />);
    const list = screen.getByRole('list', { name: /recent attempts/i });
    expect(list.querySelectorAll('li')).toHaveLength(2);
  });

  it('shows mode label for each attempt', () => {
    seedStore({
      recentAttempts: [
        makeAttempt({ id: 'a1', mode: 'dictation' }),
        makeAttempt({ id: 'a2', mode: 'sightSinging' }),
      ],
    });
    render(<HistoryPage />);
    expect(screen.getByText('Dictation')).toBeTruthy();
    expect(screen.getByText('Sight-singing')).toBeTruthy();
  });

  it('shows score labels — Correct / Partial / Wrong', () => {
    seedStore({
      recentAttempts: [
        makeAttempt({ id: 'a1', score: 1 }),
        makeAttempt({ id: 'a2', score: 0.5 }),
        makeAttempt({ id: 'a3', score: 0 }),
      ],
    });
    render(<HistoryPage />);
    expect(screen.getByText('Correct')).toBeTruthy();
    expect(screen.getByText('Partial')).toBeTruthy();
    expect(screen.getByText('Wrong')).toBeTruthy();
  });

  it('shows StreakBadge when streak is active (AC-6 on HistoryPage)', () => {
    seedStore({
      streak: { currentStreak: 5, lastPracticeDay: '2026-01-15' },
    });
    render(<HistoryPage />);
    expect(screen.getByText(/5-day streak/i)).toBeTruthy();
  });

  it('does not show streak badge when no streak recorded', () => {
    seedStore({ streak: null });
    render(<HistoryPage />);
    expect(screen.queryByText(/day streak/i)).toBeNull();
  });
});
