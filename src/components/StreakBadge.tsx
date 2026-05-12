/**
 * StreakBadge — Phase 8 (Task #12).
 *
 * Displays the learner's current practice streak count (AC-6).
 * Self-loading: calls progressStore.load() on mount so it can be placed
 * anywhere (HomePage, HistoryPage, nav bar) without a separate loader.
 *
 * Renders nothing when currentStreak is 0 or no streak has been recorded.
 */

import { useEffect } from 'react';
import { useProgressStore } from '../store/progressStore';

export default function StreakBadge() {
  const streak = useProgressStore((s) => s.streak);
  const load = useProgressStore((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  const count = streak?.currentStreak ?? 0;
  if (count === 0) return null;

  return (
    <span className="streak-badge" aria-label={`${count}-day streak`}>
      {count}-day streak
    </span>
  );
}
