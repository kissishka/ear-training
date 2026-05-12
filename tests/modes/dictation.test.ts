/**
 * tests/modes/dictation.test.ts
 *
 * Unit tests for scoreDictation (AC-4 Dictation scoring rubric).
 * audio/player is NOT called in these tests — score() is pure.
 *
 * Coverage:
 *  - Exact-pitch match → 1
 *  - Any pitch mismatch → 0
 *  - Wrong length → 0
 *  - Empty answer → 0
 *  - Never returns 0.5 (dictation is all-or-nothing)
 *  - ScaleDegree / solfege fields do NOT affect score (pitch-only match)
 */
import { describe, it, expect } from 'vitest';
import { scoreDictation } from '../../src/modes/dictation';
import type { Note } from '../../src/types/note';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeNote(pitch: number): Note {
  return { pitch, scaleDegree: { degree: 1, alteration: 'natural' }, solfege: 'do' };
}

// ---------------------------------------------------------------------------
// Exact-pitch match
// ---------------------------------------------------------------------------

describe('scoreDictation — exact pitch match → 1', () => {
  it('single identical note', () => {
    expect(scoreDictation([makeNote(60)], [makeNote(60)])).toBe(1);
  });

  it('multi-note arrays, all pitches match', () => {
    const exp = [makeNote(60), makeNote(62), makeNote(64)];
    const ans = [makeNote(60), makeNote(62), makeNote(64)];
    expect(scoreDictation(exp, ans)).toBe(1);
  });

  it('8-note melody, all correct', () => {
    const pitches = [60, 62, 64, 65, 67, 69, 71, 72];
    expect(scoreDictation(pitches.map(makeNote), pitches.map(makeNote))).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Pitch mismatch → 0
// ---------------------------------------------------------------------------

describe('scoreDictation — pitch mismatch → 0', () => {
  it('first note wrong', () => {
    expect(scoreDictation([makeNote(60)], [makeNote(61)])).toBe(0);
  });

  it('last note wrong', () => {
    const exp = [makeNote(60), makeNote(62), makeNote(64)];
    const ans = [makeNote(60), makeNote(62), makeNote(65)];
    expect(scoreDictation(exp, ans)).toBe(0);
  });

  it('middle note wrong', () => {
    const exp = [makeNote(60), makeNote(62), makeNote(64)];
    const ans = [makeNote(60), makeNote(63), makeNote(64)];
    expect(scoreDictation(exp, ans)).toBe(0);
  });

  it('off by one semitone', () => {
    expect(scoreDictation([makeNote(64)], [makeNote(65)])).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Wrong length → 0
// ---------------------------------------------------------------------------

describe('scoreDictation — wrong length → 0', () => {
  it('answer too short', () => {
    expect(scoreDictation([makeNote(60), makeNote(62)], [makeNote(60)])).toBe(0);
  });

  it('answer too long', () => {
    expect(scoreDictation([makeNote(60)], [makeNote(60), makeNote(62)])).toBe(0);
  });

  it('empty answer, non-empty expected', () => {
    expect(scoreDictation([makeNote(60)], [])).toBe(0);
  });

  it('both empty — no notes, no match', () => {
    expect(scoreDictation([], [])).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Never returns 0.5
// ---------------------------------------------------------------------------

describe('scoreDictation — never returns 0.5', () => {
  it('correct answer is exactly 1', () => {
    const result = scoreDictation([makeNote(60)], [makeNote(60)]);
    expect(result).toBe(1);
    expect(result).not.toBe(0.5);
  });

  it('incorrect answer is exactly 0', () => {
    const result = scoreDictation([makeNote(60)], [makeNote(61)]);
    expect(result).toBe(0);
    expect(result).not.toBe(0.5);
  });
});

// ---------------------------------------------------------------------------
// Pitch-only match — scaleDegree and solfege fields are ignored
// ---------------------------------------------------------------------------

describe('scoreDictation — pitch-only matching (scaleDegree/solfege ignored)', () => {
  it('same pitch, different solfege/scaleDegree → 1', () => {
    const exp: Note[] = [{
      pitch: 60,
      scaleDegree: { degree: 1, alteration: 'natural' },
      solfege: 'do',
    }];
    const ans: Note[] = [{
      pitch: 60,
      scaleDegree: { degree: 3, alteration: 'flat' },
      solfege: 'me',
    }];
    expect(scoreDictation(exp, ans)).toBe(1);
  });

  it('same scaleDegree, different pitch → 0 (only pitch matters)', () => {
    const exp: Note[] = [{
      pitch: 60,
      scaleDegree: { degree: 1, alteration: 'natural' },
      solfege: 'do',
    }];
    const ans: Note[] = [{
      pitch: 72, // octave higher — different pitch
      scaleDegree: { degree: 1, alteration: 'natural' },
      solfege: 'do',
    }];
    expect(scoreDictation(exp, ans)).toBe(0);
  });
});
