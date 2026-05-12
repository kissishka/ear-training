/**
 * Tests for interval recognition mode — Task #9.
 *
 * Critical (plan constraint):
 *   scoreInterval returns 1 only if BOTH name AND direction match.
 *   Both negative paths must be explicitly tested:
 *     - name mismatch alone  → 0
 *     - direction mismatch alone → 0
 */
import { describe, it, expect } from 'vitest';
import { scoreInterval } from '../../src/modes/intervalRecognition';
import type { IntervalAnswer } from '../../src/modes/intervalRecognition';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const P5_ASC: IntervalAnswer = { name: '5P', direction: 'ascending' };
const P5_DESC: IntervalAnswer = { name: '5P', direction: 'descending' };
const M3_ASC: IntervalAnswer = { name: '3M', direction: 'ascending' };
const M3_DESC: IntervalAnswer = { name: '3M', direction: 'descending' };
const UNISON: IntervalAnswer = { name: '1P', direction: 'unison' };

// ---------------------------------------------------------------------------
// Positive paths — both fields match
// ---------------------------------------------------------------------------

describe('scoreInterval — positive paths', () => {
  it('returns 1 when name AND direction both match (ascending P5)', () => {
    expect(scoreInterval(P5_ASC, { name: '5P', direction: 'ascending' })).toBe(1);
  });

  it('returns 1 when name AND direction both match (descending P5)', () => {
    expect(scoreInterval(P5_DESC, { name: '5P', direction: 'descending' })).toBe(1);
  });

  it('returns 1 for unison when both fields match', () => {
    expect(scoreInterval(UNISON, { name: '1P', direction: 'unison' })).toBe(1);
  });

  it('returns 1 for a minor 2nd ascending', () => {
    const m2: IntervalAnswer = { name: '2m', direction: 'ascending' };
    expect(scoreInterval(m2, { name: '2m', direction: 'ascending' })).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Negative path 1 — direction mismatch alone (name is correct)
// ---------------------------------------------------------------------------

describe('scoreInterval — negative path: direction mismatch alone', () => {
  it('returns 0 when name matches (5P) but direction is descending vs ascending', () => {
    // expected: ascending; answer: descending — direction wrong, name correct
    expect(scoreInterval(P5_ASC, P5_DESC)).toBe(0);
  });

  it('returns 0 when name matches (3M) but direction is ascending vs descending', () => {
    expect(scoreInterval(M3_DESC, M3_ASC)).toBe(0);
  });

  it('returns 0 when name matches but direction is unison vs ascending', () => {
    const unisonAsc: IntervalAnswer = { name: '1P', direction: 'ascending' };
    expect(scoreInterval(UNISON, unisonAsc)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Negative path 2 — name mismatch alone (direction is correct)
// ---------------------------------------------------------------------------

describe('scoreInterval — negative path: name mismatch alone', () => {
  it('returns 0 when direction matches (ascending) but name is 3M vs 5P', () => {
    // expected: 5P ascending; answer: 3M ascending — name wrong, direction correct
    expect(scoreInterval(P5_ASC, M3_ASC)).toBe(0);
  });

  it('returns 0 when direction matches (descending) but name differs', () => {
    expect(scoreInterval(P5_DESC, M3_DESC)).toBe(0);
  });

  it('returns 0 when direction matches but name is tritone vs perfect 4th', () => {
    const tritone: IntervalAnswer = { name: '4A', direction: 'ascending' };
    const p4: IntervalAnswer = { name: '4P', direction: 'ascending' };
    expect(scoreInterval(tritone, p4)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Both fields mismatch
// ---------------------------------------------------------------------------

describe('scoreInterval — neither field matches', () => {
  it('returns 0 when both name and direction are wrong', () => {
    expect(scoreInterval(P5_ASC, M3_DESC)).toBe(0);
  });
});
