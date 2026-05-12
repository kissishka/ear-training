import { describe, it, expect } from 'vitest';
import { solfegeFor } from '../../src/music/solfege';
import { scaleFor } from '../../src/music/tonality';
import type { ModeName, ScaleDegreeNumber } from '../../src/types/recipe';

const ALL_TONICS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const MODES: ModeName[] = ['major', 'minor'];

describe('solfegeFor — natural diatonic degrees', () => {
  const expected: Record<ScaleDegreeNumber, string> = {
    1: 'do',
    2: 're',
    3: 'mi',
    4: 'fa',
    5: 'sol',
    6: 'la',
    7: 'ti',
  };

  for (const [deg, syllable] of Object.entries(expected)) {
    it(`degree ${deg} natural → "${syllable}"`, () => {
      expect(
        solfegeFor({ degree: Number(deg) as ScaleDegreeNumber, alteration: 'natural' }),
      ).toBe(syllable);
    });
  }
});

describe('solfegeFor — chromatic flat forms (spec: ra, me, se, le, te)', () => {
  it('degree 2 flat → "ra"', () => {
    expect(solfegeFor({ degree: 2, alteration: 'flat' })).toBe('ra');
  });
  it('degree 3 flat → "me"', () => {
    expect(solfegeFor({ degree: 3, alteration: 'flat' })).toBe('me');
  });
  it('degree 5 flat → "se"', () => {
    expect(solfegeFor({ degree: 5, alteration: 'flat' })).toBe('se');
  });
  it('degree 6 flat → "le"', () => {
    expect(solfegeFor({ degree: 6, alteration: 'flat' })).toBe('le');
  });
  it('degree 7 flat → "te"', () => {
    expect(solfegeFor({ degree: 7, alteration: 'flat' })).toBe('te');
  });
});

describe('solfegeFor — sharp forms', () => {
  it('degree 1 sharp → "di"', () => {
    expect(solfegeFor({ degree: 1, alteration: 'sharp' })).toBe('di');
  });
  it('degree 2 sharp → "ri"', () => {
    expect(solfegeFor({ degree: 2, alteration: 'sharp' })).toBe('ri');
  });
  it('degree 4 sharp → "fi"', () => {
    expect(solfegeFor({ degree: 4, alteration: 'sharp' })).toBe('fi');
  });
  it('degree 5 sharp → "si"', () => {
    expect(solfegeFor({ degree: 5, alteration: 'sharp' })).toBe('si');
  });
  it('degree 6 sharp → "li"', () => {
    expect(solfegeFor({ degree: 6, alteration: 'sharp' })).toBe('li');
  });
});

describe('solfegeFor — major scale solfege sequence', () => {
  it('C major → do re mi fa sol la ti', () => {
    const scale = scaleFor('C', 'major');
    const syllables = scale.map(solfegeFor);
    expect(syllables).toEqual(['do', 're', 'mi', 'fa', 'sol', 'la', 'ti']);
  });
});

describe('solfegeFor — minor scale solfege sequence', () => {
  it('C minor → do re me fa sol le te', () => {
    const scale = scaleFor('C', 'minor');
    const syllables = scale.map(solfegeFor);
    expect(syllables).toEqual(['do', 're', 'me', 'fa', 'sol', 'le', 'te']);
  });
});

describe('solfegeFor — all 12 tonics × 2 modes return valid strings', () => {
  for (const tonic of ALL_TONICS) {
    for (const mode of MODES) {
      it(`${tonic} ${mode} — all 7 degrees produce non-empty solfege`, () => {
        const scale = scaleFor(tonic, mode);
        for (const deg of scale) {
          const syllable = solfegeFor(deg);
          expect(typeof syllable).toBe('string');
          expect(syllable.length).toBeGreaterThan(0);
        }
      });
    }
  }
});
