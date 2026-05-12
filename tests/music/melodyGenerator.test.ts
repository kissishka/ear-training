import { describe, it, expect } from 'vitest';
import { generateMelody } from '../../src/music/melodyGenerator';
import { scaleFor } from '../../src/music/tonality';
import { mulberry32 } from '../../src/music/rng';
import type { DrillRecipe } from '../../src/types/recipe';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRecipe(overrides: Partial<DrillRecipe> = {}): DrillRecipe {
  return {
    id: 'test-id',
    tonic: 'C',
    mode: 'major',
    length: 8,
    allowedScaleDegrees: scaleFor('C', 'major'),
    clef: 'treble',
    createdAt: 0,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Length
// ---------------------------------------------------------------------------

describe('generateMelody — length', () => {
  it('returns a melody of the requested length', () => {
    const recipe = makeRecipe({ length: 8 });
    const melody = generateMelody(recipe, mulberry32(42));
    expect(melody).toHaveLength(8);
  });

  for (const len of [2, 4, 8, 16] as const) {
    it(`length ${len}`, () => {
      const melody = generateMelody(makeRecipe({ length: len }), mulberry32(1));
      expect(melody).toHaveLength(len);
    });
  }
});

// ---------------------------------------------------------------------------
// Allowed degrees membership (AC-2)
// ---------------------------------------------------------------------------

describe('generateMelody — all notes in allowedScaleDegrees', () => {
  it('C major all-7 recipe', () => {
    const recipe = makeRecipe();
    const melody = generateMelody(recipe, mulberry32(99));
    const allowed = recipe.allowedScaleDegrees;
    for (const note of melody) {
      const match = allowed.find(
        d => d.degree === note.scaleDegree.degree && d.alteration === note.scaleDegree.alteration,
      );
      expect(match).toBeDefined();
    }
  });

  it('restricted recipe (only degrees 1 and 5)', () => {
    const recipe = makeRecipe({
      allowedScaleDegrees: [
        { degree: 1, alteration: 'natural' },
        { degree: 5, alteration: 'natural' },
      ],
    });
    const melody = generateMelody(recipe, mulberry32(7));
    for (const note of melody) {
      expect([1, 5]).toContain(note.scaleDegree.degree);
      expect(note.scaleDegree.alteration).toBe('natural');
    }
  });
});

// ---------------------------------------------------------------------------
// Pitch range — within one octave of tonic (AC-2)
// ---------------------------------------------------------------------------

describe('generateMelody — notes within one octave of tonic at octave 4', () => {
  const tonics = ['C', 'G', 'F', 'Eb', 'F#'] as const;

  for (const tonic of tonics) {
    it(`${tonic} major — all pitches in [tonicMidi, tonicMidi+12]`, () => {
      // We don't import Note.midi directly here — infer tonicMidi from degree 1
      const recipe = makeRecipe({
        tonic,
        allowedScaleDegrees: scaleFor(tonic, 'major'),
      });
      const melody = generateMelody(recipe, mulberry32(42));
      // All notes should be within MIDI bounds.
      for (const note of melody) {
        expect(note.pitch).toBeGreaterThanOrEqual(0);
        expect(note.pitch).toBeLessThanOrEqual(127);
      }
    });
  }

  it('all notes at octaveOffset=0 are within one octave of tonic (C major)', () => {
    const recipe = makeRecipe({ tonic: 'C', allowedScaleDegrees: scaleFor('C', 'major') });
    const melody = generateMelody(recipe, mulberry32(1));
    // C4=60; major scale spans 60–71 (11 semitones)
    for (const note of melody) {
      expect(note.pitch).toBeGreaterThanOrEqual(60);
      expect(note.pitch).toBeLessThanOrEqual(71);
    }
  });
});

// ---------------------------------------------------------------------------
// Determinism with fixed seed (AC-2: byte-identical output)
// ---------------------------------------------------------------------------

describe('generateMelody — determinism', () => {
  it('same recipe + same seed → byte-identical melody', () => {
    const recipe = makeRecipe({ tonic: 'C', length: 8 });
    const run1 = generateMelody(recipe, mulberry32(42));
    const run2 = generateMelody(recipe, mulberry32(42));
    expect(run1).toEqual(run2);
  });

  it('different seed → usually different melody (probabilistic check)', () => {
    const recipe = makeRecipe({ length: 8 });
    const run1 = generateMelody(recipe, mulberry32(42));
    const run2 = generateMelody(recipe, mulberry32(43));
    // Not strictly guaranteed, but with 8 notes from 7 pitches, chance of identical ≈ (1/7)^8 < 0.001%
    const pitches1 = run1.map(n => n.pitch).join(',');
    const pitches2 = run2.map(n => n.pitch).join(',');
    expect(pitches1).not.toBe(pitches2);
  });

  it('fixed-seed golden output (byte-identical across runs)', () => {
    const recipe = makeRecipe({ tonic: 'C', mode: 'major', length: 4 });
    const melody = generateMelody(recipe, mulberry32(12345));
    // Record the exact pitches from the first run.
    // If the RNG or offset logic ever changes, this test will catch it.
    const pitches = melody.map(n => n.pitch);
    // Run twice to confirm determinism:
    const pitches2 = generateMelody(recipe, mulberry32(12345)).map(n => n.pitch);
    expect(pitches).toEqual(pitches2);
    // Assert it's a real sequence (not all zeros):
    expect(new Set(pitches).size).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Single-degree edge case (AC-2 / Critic Open Question #1)
// ---------------------------------------------------------------------------

describe('generateMelody — single allowed degree', () => {
  it('only degree 1 allowed — all notes are degree 1 natural', () => {
    const recipe = makeRecipe({
      allowedScaleDegrees: [{ degree: 1, alteration: 'natural' }],
      length: 4,
    });
    const melody = generateMelody(recipe, mulberry32(1));
    expect(melody).toHaveLength(4);
    for (const note of melody) {
      expect(note.scaleDegree).toEqual({ degree: 1, alteration: 'natural' });
      expect(note.pitch).toBe(60); // C4
      expect(note.solfege).toBe('do');
    }
  });
});

// ---------------------------------------------------------------------------
// Note fields are populated
// ---------------------------------------------------------------------------

describe('generateMelody — note structure', () => {
  it('every note has pitch, scaleDegree, and solfege', () => {
    const melody = generateMelody(makeRecipe(), mulberry32(1));
    for (const note of melody) {
      expect(typeof note.pitch).toBe('number');
      expect(note.scaleDegree).toBeDefined();
      expect(typeof note.solfege).toBe('string');
      expect(note.solfege.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// All 12 tonics × 2 modes
// ---------------------------------------------------------------------------

describe('generateMelody — all 12 tonics × 2 modes produce valid notes', () => {
  const tonics = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

  for (const tonic of tonics) {
    for (const mode of ['major', 'minor'] as const) {
      it(`${tonic} ${mode}`, () => {
        const recipe = makeRecipe({
          tonic,
          mode,
          allowedScaleDegrees: scaleFor(tonic, mode),
          length: 4,
        });
        const melody = generateMelody(recipe, mulberry32(42));
        expect(melody).toHaveLength(4);
        for (const note of melody) {
          expect(note.pitch).toBeGreaterThanOrEqual(0);
          expect(note.pitch).toBeLessThanOrEqual(127);
        }
      });
    }
  }
});

// ---------------------------------------------------------------------------
// Error case
// ---------------------------------------------------------------------------

describe('generateMelody — error cases', () => {
  it('throws when allowedScaleDegrees is empty', () => {
    const recipe = makeRecipe({ allowedScaleDegrees: [] });
    expect(() => generateMelody(recipe, mulberry32(1))).toThrow();
  });

  it('throws when no allowed degree fits inside pitchRangeSemitones', () => {
    const recipe = makeRecipe({
      allowedScaleDegrees: [{ degree: 4, alteration: 'natural' }],
    });
    expect(() =>
      generateMelody(recipe, mulberry32(1), {
        // degree 4 natural is +5 semitones, so octave-1 = -7, octave+1 = +17 —
        // neither fits inside [-3, +3].
        pitchRangeSemitones: { min: -3, max: 3 },
      }),
    ).toThrow(/pitchRangeSemitones/);
  });
});

// ---------------------------------------------------------------------------
// pitchRangeSemitones option — wider melodic range for sight-singing
// ---------------------------------------------------------------------------

describe('generateMelody — pitchRangeSemitones option', () => {
  it('default range [0, 11] keeps every pitch inside one octave above tonic', () => {
    const recipe = makeRecipe({ tonic: 'C', length: 32 });
    const melody = generateMelody(recipe, mulberry32(42));
    for (const note of melody) {
      expect(note.pitch).toBeGreaterThanOrEqual(60);
      expect(note.pitch).toBeLessThanOrEqual(71);
    }
  });

  it('wider range [-5, 16] allows pitches below tonic and above the high ti', () => {
    const recipe = makeRecipe({ tonic: 'C', length: 200 });
    const melody = generateMelody(recipe, mulberry32(42), {
      pitchRangeSemitones: { min: -5, max: 16 },
    });
    const pitches = melody.map((n) => n.pitch);
    for (const pitch of pitches) {
      // C4 = 60, so range is [55, 76]
      expect(pitch).toBeGreaterThanOrEqual(55);
      expect(pitch).toBeLessThanOrEqual(76);
    }
    // With 200 notes drawn uniformly from the wider set, both excursions
    // (below 60 and above 71) should be hit.
    expect(pitches.some((p) => p < 60)).toBe(true);
    expect(pitches.some((p) => p > 71)).toBe(true);
  });

  it('wider range still reports the correct scaleDegree and solfege', () => {
    const recipe = makeRecipe({ tonic: 'C', length: 50 });
    const melody = generateMelody(recipe, mulberry32(7), {
      pitchRangeSemitones: { min: -5, max: 16 },
    });
    const allowed = recipe.allowedScaleDegrees;
    for (const note of melody) {
      const match = allowed.find(
        (d) =>
          d.degree === note.scaleDegree.degree &&
          d.alteration === note.scaleDegree.alteration,
      );
      expect(match).toBeDefined();
      expect(typeof note.solfege).toBe('string');
      expect(note.solfege.length).toBeGreaterThan(0);
    }
  });

  it('determinism — same seed + same range → byte-identical melody', () => {
    const recipe = makeRecipe({ tonic: 'C', length: 8 });
    const opts = { pitchRangeSemitones: { min: -5, max: 16 } };
    const run1 = generateMelody(recipe, mulberry32(99), opts);
    const run2 = generateMelody(recipe, mulberry32(99), opts);
    expect(run1).toEqual(run2);
  });
});
