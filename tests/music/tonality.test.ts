import { describe, it, expect } from 'vitest';
import { scaleFor, pitchFor, scaleDegreeOf, MAJOR_STEPS, MINOR_STEPS } from '../../src/music/tonality';
import type { ModeName, ScaleDegreeNumber } from '../../src/types/recipe';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ALL_TONICS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const MODES: ModeName[] = ['major', 'minor'];

// MIDI for C4 = 60
const C4 = 60;

// ---------------------------------------------------------------------------
// Interval patterns
// ---------------------------------------------------------------------------

describe('interval patterns', () => {
  it('MAJOR_STEPS sums to 12', () => {
    expect(MAJOR_STEPS.reduce((a, b) => a + b, 0)).toBe(12);
  });
  it('MINOR_STEPS sums to 12', () => {
    expect(MINOR_STEPS.reduce((a, b) => a + b, 0)).toBe(12);
  });
});

// ---------------------------------------------------------------------------
// scaleFor
// ---------------------------------------------------------------------------

describe('scaleFor', () => {
  it('returns 7 degrees for major', () => {
    const scale = scaleFor('C', 'major');
    expect(scale).toHaveLength(7);
  });

  it('major scale — all degrees natural', () => {
    const scale = scaleFor('C', 'major');
    for (let i = 0; i < 7; i++) {
      expect(scale[i]!.alteration).toBe('natural');
      expect(scale[i]!.degree).toBe(i + 1);
    }
  });

  it('minor scale — degrees 3,6,7 are flat, rest natural', () => {
    const scale = scaleFor('C', 'minor');
    expect(scale).toHaveLength(7);
    const expected = [
      { degree: 1, alteration: 'natural' },
      { degree: 2, alteration: 'natural' },
      { degree: 3, alteration: 'flat' },
      { degree: 4, alteration: 'natural' },
      { degree: 5, alteration: 'natural' },
      { degree: 6, alteration: 'flat' },
      { degree: 7, alteration: 'flat' },
    ];
    expect(scale).toEqual(expected);
  });

  it('tonic parameter does not change returned scale degrees', () => {
    const cMajor = scaleFor('C', 'major');
    const gMajor = scaleFor('G', 'major');
    const dbMajor = scaleFor('Db', 'major');
    expect(cMajor).toEqual(gMajor);
    expect(cMajor).toEqual(dbMajor);
  });

  it('all 12 tonics × 2 modes return 7 degrees', () => {
    for (const tonic of ALL_TONICS) {
      for (const mode of MODES) {
        const scale = scaleFor(tonic, mode);
        expect(scale).toHaveLength(7);
        for (const deg of scale) {
          expect(deg.degree).toBeGreaterThanOrEqual(1);
          expect(deg.degree).toBeLessThanOrEqual(7);
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// pitchFor — C major
// ---------------------------------------------------------------------------

describe('pitchFor — C major diatonic degrees', () => {
  const diatonicMidi = [60, 62, 64, 65, 67, 69, 71]; // C D E F G A B at octave 4

  for (let i = 0; i < 7; i++) {
    it(`degree ${i + 1} natural → MIDI ${diatonicMidi[i]}`, () => {
      const pitch = pitchFor('C', { degree: (i + 1) as ScaleDegreeNumber, alteration: 'natural' }, 0);
      expect(pitch).toBe(diatonicMidi[i]);
    });
  }
});

describe('pitchFor — C major chromatic alterations', () => {
  it('degree 3 flat → Eb4 (MIDI 63)', () => {
    expect(pitchFor('C', { degree: 3, alteration: 'flat' }, 0)).toBe(63);
  });
  it('degree 4 sharp → F#4 (MIDI 66)', () => {
    expect(pitchFor('C', { degree: 4, alteration: 'sharp' }, 0)).toBe(66);
  });
  it('degree 6 flat → Ab4 (MIDI 68)', () => {
    expect(pitchFor('C', { degree: 6, alteration: 'flat' }, 0)).toBe(68);
  });
  it('degree 7 flat → Bb4 (MIDI 70)', () => {
    expect(pitchFor('C', { degree: 7, alteration: 'flat' }, 0)).toBe(70);
  });
  it('degree 2 flat → Db4 (MIDI 61)', () => {
    expect(pitchFor('C', { degree: 2, alteration: 'flat' }, 0)).toBe(61);
  });
});

describe('pitchFor — C natural minor via scaleFor', () => {
  it('minor diatonic degrees match expected MIDI pitches', () => {
    const scale = scaleFor('C', 'minor');
    // C D Eb F G Ab Bb
    const expected = [60, 62, 63, 65, 67, 68, 70];
    for (let i = 0; i < 7; i++) {
      const pitch = pitchFor('C', scale[i]!, 0);
      expect(pitch).toBe(expected[i]);
    }
  });
});

describe('pitchFor — octave offset', () => {
  it('octaveOffset = 1 adds 12 semitones', () => {
    const base = pitchFor('C', { degree: 1, alteration: 'natural' }, 0);
    const up1 = pitchFor('C', { degree: 1, alteration: 'natural' }, 1);
    expect(up1 - base).toBe(12);
  });
  it('octaveOffset = -1 subtracts 12 semitones', () => {
    const base = pitchFor('C', { degree: 5, alteration: 'natural' }, 0);
    const down1 = pitchFor('C', { degree: 5, alteration: 'natural' }, -1);
    expect(base - down1).toBe(12);
  });
});

describe('pitchFor — G major diatonic', () => {
  it('degree 1 → G4 (MIDI 67)', () => {
    expect(pitchFor('G', { degree: 1, alteration: 'natural' }, 0)).toBe(67);
  });
  it('degree 7 natural → F#5 (MIDI 78)', () => {
    // G4=67, major offsets: [0,2,4,5,7,9,11] → degree 7 = 67+11 = 78
    expect(pitchFor('G', { degree: 7, alteration: 'natural' }, 0)).toBe(78);
  });
});

// ---------------------------------------------------------------------------
// scaleDegreeOf
// ---------------------------------------------------------------------------

describe('scaleDegreeOf — C major, all 12 pitch classes', () => {
  const expected = [
    { degree: 1, alteration: 'natural' },  // C  = 60
    { degree: 2, alteration: 'flat' },      // C# = 61  (♭2)
    { degree: 2, alteration: 'natural' },   // D  = 62
    { degree: 3, alteration: 'flat' },      // Eb = 63  (♭3)
    { degree: 3, alteration: 'natural' },   // E  = 64
    { degree: 4, alteration: 'natural' },   // F  = 65
    { degree: 4, alteration: 'sharp' },     // F# = 66  (♯4 in major)
    { degree: 5, alteration: 'natural' },   // G  = 67
    { degree: 6, alteration: 'flat' },      // Ab = 68  (♭6)
    { degree: 6, alteration: 'natural' },   // A  = 69
    { degree: 7, alteration: 'flat' },      // Bb = 70  (♭7)
    { degree: 7, alteration: 'natural' },   // B  = 71
  ] as const;

  for (let pc = 0; pc < 12; pc++) {
    it(`MIDI ${C4 + pc} → ${JSON.stringify(expected[pc])}`, () => {
      const result = scaleDegreeOf(C4 + pc, 'C', 'major');
      expect(result).toEqual(expected[pc]);
    });
  }
});

describe('scaleDegreeOf — C minor, tritone resolves to ♭5 not ♯4', () => {
  it('MIDI 66 (F#4 / Gb4) → {5, flat} in minor', () => {
    expect(scaleDegreeOf(66, 'C', 'minor')).toEqual({ degree: 5, alteration: 'flat' });
  });
  it('MIDI 66 (F#4) → {4, sharp} in major', () => {
    expect(scaleDegreeOf(66, 'C', 'major')).toEqual({ degree: 4, alteration: 'sharp' });
  });
});

describe('scaleDegreeOf — handles pitches in different octaves', () => {
  it('C3 (MIDI 48) in C major → {1, natural}', () => {
    expect(scaleDegreeOf(48, 'C', 'major')).toEqual({ degree: 1, alteration: 'natural' });
  });
  it('G5 (MIDI 79) in C major → {5, natural}', () => {
    expect(scaleDegreeOf(79, 'C', 'major')).toEqual({ degree: 5, alteration: 'natural' });
  });
});

// ---------------------------------------------------------------------------
// Round-trip: scaleDegreeOf(pitchFor(tonic, deg, 0), tonic, mode) === deg
// ---------------------------------------------------------------------------

describe('round-trip: pitchFor → scaleDegreeOf', () => {
  for (const tonic of ALL_TONICS) {
    for (const mode of MODES) {
      it(`all diatonic degrees round-trip in ${tonic} ${mode}`, () => {
        const scale = scaleFor(tonic, mode);
        for (const deg of scale) {
          const pitch = pitchFor(tonic, deg, 0);
          const recovered = scaleDegreeOf(pitch, tonic, mode);
          expect(recovered).toEqual(deg);
        }
      });
    }
  }
});

// ---------------------------------------------------------------------------
// scaleDegreeOf — spot checks for non-C tonics
// ---------------------------------------------------------------------------

describe('scaleDegreeOf — G major spot checks', () => {
  it('G4 (67) → {1, natural}', () => {
    expect(scaleDegreeOf(67, 'G', 'major')).toEqual({ degree: 1, alteration: 'natural' });
  });
  it('F#4 (66) → {7, natural} (major 7th of G)', () => {
    expect(scaleDegreeOf(66, 'G', 'major')).toEqual({ degree: 7, alteration: 'natural' });
  });
  it('Bb4 (70) → {3, flat} in G major (b3)', () => {
    expect(scaleDegreeOf(70, 'G', 'major')).toEqual({ degree: 3, alteration: 'flat' });
  });
});
