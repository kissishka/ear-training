/**
 * HistoryPage — Phase 8 (Task #12).
 *
 * Displays the learner's 50 most-recent attempts (AC-5) and current streak
 * (AC-6 via StreakBadge). No aggregations — mastery/mistake analysis is
 * deferred to post-MVP (Non-Goals).
 */

import { useEffect } from 'react';
import { useProgressStore } from '../store/progressStore';
import StreakBadge from '../components/StreakBadge';
import type { Attempt } from '../types/attempt';

function modeLabel(mode: Attempt['mode']): string {
  switch (mode) {
    case 'dictation':          return 'Dictation';
    case 'sightSinging':       return 'Sight-singing';
    case 'intervalRecognition': return 'Interval';
    case 'scaleDegree':        return 'Scale degree';
  }
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

function scoreLabel(score: 0 | 0.5 | 1): { label: string; cls: string; symbol: string } {
  if (score === 1)   return { label: 'Correct', cls: 'result-correct', symbol: '✓' };
  if (score === 0.5) return { label: 'Partial', cls: 'result-partial', symbol: '~' };
  return { label: 'Wrong', cls: 'result-wrong', symbol: '✗' };
}

export default function HistoryPage() {
  const recentAttempts = useProgressStore((s) => s.recentAttempts);
  const load = useProgressStore((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="app-shell">
      <div className="page-header">
        <h1>History</h1>
        <StreakBadge />
      </div>

      {recentAttempts.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-emoji" aria-hidden="true">📝</span>
          <h2 style={{ marginBottom: 6 }}>No attempts yet</h2>
          <p className="muted">Complete a session to see your recent attempts here.</p>
        </div>
      ) : (
        <ul
          aria-label="Recent attempts"
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {recentAttempts.map((attempt) => {
            const s = scoreLabel(attempt.score);
            return (
              <li
                key={attempt.id}
                className="card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  gap: 12,
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span className={s.cls} style={{ fontSize: '1.1rem', fontWeight: 700, width: 18, textAlign: 'center' }} aria-hidden="true">
                    {s.symbol}
                  </span>
                  <span style={{ fontWeight: 500 }}>{modeLabel(attempt.mode)}</span>
                  <span className="faint tiny" aria-hidden="true">·</span>
                  <span className={`tiny ${s.cls}`} style={{ fontWeight: 500 }}>{s.label}</span>
                </span>
                <span className="faint tiny">{formatDate(attempt.completedAt)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
