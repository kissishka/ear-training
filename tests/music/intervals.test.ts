import { describe, it, expect } from 'vitest';
import { intervalBetween } from '../../src/music/intervals';
import type { Note } from '../../src/types/note';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeNote(pitch: number): Note {
  return { pitch, scaleDegree: { degree: 1, alteration: 'natural' }, solfege: 'do' };
}

// ---------------------------------------------------------------------------
// Basic direction
// ---------------------------------------------------------------------------

describe('intervalBetween — direction', () => {
  it('ascending when b > a', () => {
    const { direction } = intervalBetween(makeNote(60), makeNote(64));
    expect(direction).toBe('ascending');
  });

  it('descending when b < a', () => {
    const { direction } = intervalBetween(makeNote(64), makeNote(60));
    expect(direction).toBe('descending');
  });

  it('unison when a === b', () => {
    const { direction } = intervalBetween(makeNote(60), makeNote(60));
    expect(direction).toBe('unison');
  });
});

// ---------------------------------------------------------------------------
// Interval names (based on tonal Interval.distance)
// ---------------------------------------------------------------------------

describe('intervalBetween — named intervals ascending from C4 (60)', () => {
  const cases: [number, string][] = [
    [60, '1P'],  // unison
    [61, '2m'],  // minor second
    [62, '2M'],  // major second
    [63, '3m'],  // minor third
    [64, '3M'],  // major third
    [65, '4P'],  // perfect fourth
    [66, '5d'],  // diminished fifth (tritone) — tonal uses 5d because Note.fromMidi prefers flats (Gb4 vs F#4)
    [67, '5P'],  // perfect fifth
    [68, '6m'],  // minor sixth
    [69, '6M'],  // major sixth
    [70, '7m'],  // minor seventh
    [71, '7M'],  // major seventh
    [72, '8P'],  // octave
  ];

  for (const [targetPitch, expectedName] of cases) {
    it(`C4→${targetPitch} → name "${expectedName}"`, () => {
      const { name } = intervalBetween(makeNote(60), makeNote(targetPitch));
      expect(name).toBe(expectedName);
    });
  }
});

describe('intervalBetween — descending intervals strip the leading minus', () => {
  it('E4→C4 → name "3M" (not "-3M")', () => {
    const { name, direction } = intervalBetween(makeNote(64), makeNote(60));
    expect(name).toBe('3M');
    expect(direction).toBe('descending');
  });

  it('G4→C4 → name "5P", descending', () => {
    const { name, direction } = intervalBetween(makeNote(67), makeNote(60));
    expect(name).toBe('5P');
    expect(direction).toBe('descending');
  });
});

// ---------------------------------------------------------------------------
// All chromatic pairs in a two-octave range (AC-2 / intervals test requirement)
// ---------------------------------------------------------------------------

describe('intervalBetween — all chromatic pairs across two octaves', () => {
  // From C4 (60) to C6 (84): 25 pitches → 600 ascending pairs
  it('all ascending pairs return a non-empty name and ascending direction', () => {
    for (let a = 60; a <= 83; a++) {
      for (let b = a + 1; b <= 84; b++) {
        const result = intervalBetween(makeNote(a), makeNote(b));
        expect(result.name.length).toBeGreaterThan(0);
        expect(result.direction).toBe('ascending');
      }
    }
  });

  it('all descending pairs return a non-empty name and descending direction', () => {
    for (let a = 61; a <= 84; a++) {
      for (let b = 60; b < a; b++) {
        const result = intervalBetween(makeNote(a), makeNote(b));
        expect(result.name.length).toBeGreaterThan(0);
        expect(result.direction).toBe('descending');
        expect(result.name.startsWith('-')).toBe(false);
      }
    }
  });
});
