import { describe, it, expect, vi, beforeEach } from 'vitest';
import { scoreScaleDegree, scaleDegreeMode } from '../../src/modes/scaleDegree';
import type { ScaleDegree, DrillRecipe } from '../../src/types/recipe';

// ---------------------------------------------------------------------------
// Mock audio — prevents Tone.js from crashing in jsdom
// ---------------------------------------------------------------------------

vi.mock('../../src/audio/cadence', () => ({
  playCadence: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../src/audio/player', () => ({
  playNote: vi.fn(),
}));
vi.mock('../../src/audio/synth', () => ({
  getInstrument: vi.fn(() => ({
    triggerAttackRelease: vi.fn(),
  })),
  initAudio: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const SD_NAT_4: ScaleDegree = { degree: 4, alteration: 'natural' }; // fa
const SD_SHP_4: ScaleDegree = { degree: 4, alteration: 'sharp' };   // fi
const SD_FLT_4: ScaleDegree = { degree: 4, alteration: 'flat' };    // (diminished 4th — unusual)
const SD_NAT_5: ScaleDegree = { degree: 5, alteration: 'natural' }; // sol

const RECIPE_C_MAJOR: DrillRecipe = {
  id: 'test-1',
  tonic: 'C',
  mode: 'major',
  length: 4,
  allowedScaleDegrees: [SD_NAT_4, SD_SHP_4, SD_NAT_5],
  clef: 'treble',
  createdAt: 0,
};

// ---------------------------------------------------------------------------
// scoreScaleDegree — positive paths
// ---------------------------------------------------------------------------

describe('scoreScaleDegree — positive path', () => {
  it('exact match on natural degree → 1', () => {
    expect(scoreScaleDegree(SD_NAT_4, SD_NAT_4)).toBe(1);
  });

  it('exact match on sharp degree → 1', () => {
    expect(scoreScaleDegree(SD_SHP_4, SD_SHP_4)).toBe(1);
  });

  it('all 7 natural degrees match themselves → 1', () => {
    for (let d = 1; d <= 7; d++) {
      const sd: ScaleDegree = { degree: d as ScaleDegree['degree'], alteration: 'natural' };
      expect(scoreScaleDegree(sd, sd)).toBe(1);
    }
  });
});

// ---------------------------------------------------------------------------
// scoreScaleDegree — REQUIRED negative path (Critic Required Change L)
// Wrong alteration with correct degree MUST score 0
// ---------------------------------------------------------------------------

describe('scoreScaleDegree — negative path (Critic Required Change L)', () => {
  it('REQUIRED: correct degree, wrong alteration (natural vs sharp) → 0', () => {
    expect(scoreScaleDegree(SD_SHP_4, SD_NAT_4)).toBe(0);
  });

  it('REQUIRED: correct degree, wrong alteration (sharp vs flat) → 0', () => {
    expect(scoreScaleDegree(SD_SHP_4, SD_FLT_4)).toBe(0);
  });

  it('REQUIRED: correct degree, wrong alteration (natural vs flat) → 0', () => {
    expect(scoreScaleDegree(SD_NAT_4, SD_FLT_4)).toBe(0);
  });

  it('wrong degree, correct alteration → 0', () => {
    expect(scoreScaleDegree(SD_NAT_4, SD_NAT_5)).toBe(0);
  });

  it('both degree and alteration wrong → 0', () => {
    expect(scoreScaleDegree(SD_SHP_4, SD_NAT_5)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// scaleDegreeMode.score — delegates to scoreScaleDegree (same contract)
// ---------------------------------------------------------------------------

describe('scaleDegreeMode.score', () => {
  it('returns 1 for exact match', () => {
    expect(scaleDegreeMode.score(SD_NAT_4, SD_NAT_4)).toBe(1);
  });

  it('returns 0 for wrong alteration (correct degree)', () => {
    expect(scaleDegreeMode.score(SD_SHP_4, SD_NAT_4)).toBe(0);
  });

  it('returns 0 for wrong degree', () => {
    expect(scaleDegreeMode.score(SD_NAT_4, SD_NAT_5)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// scaleDegreeMode.run — picks from allowedScaleDegrees, calls audio
// ---------------------------------------------------------------------------

describe('scaleDegreeMode.run', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns expected ScaleDegree from allowedScaleDegrees', async () => {
    const result = await scaleDegreeMode.run(RECIPE_C_MAJOR, { partialAnswer: null });
    const validDegrees = RECIPE_C_MAJOR.allowedScaleDegrees;
    expect(validDegrees).toContainEqual(result.expected);
  });

  it('records startedAt as a ms-epoch timestamp', async () => {
    const before = Date.now();
    const result = await scaleDegreeMode.run(RECIPE_C_MAJOR, { partialAnswer: null });
    const after = Date.now();
    expect(result.startedAt).toBeGreaterThanOrEqual(before);
    expect(result.startedAt).toBeLessThanOrEqual(after);
  });

  it('calls playCadence with the correct tonic and mode', async () => {
    const { playCadence } = await import('../../src/audio/cadence');
    await scaleDegreeMode.run(RECIPE_C_MAJOR, { partialAnswer: null });
    expect(playCadence).toHaveBeenCalledWith('C', 'major');
  });

  it('calls playNote after the cadence', async () => {
    const { playNote } = await import('../../src/audio/player');
    await scaleDegreeMode.run(RECIPE_C_MAJOR, { partialAnswer: null });
    expect(playNote).toHaveBeenCalledTimes(1);
  });

  it('throws when allowedScaleDegrees is empty', async () => {
    const emptyRecipe: DrillRecipe = { ...RECIPE_C_MAJOR, allowedScaleDegrees: [] };
    await expect(
      scaleDegreeMode.run(emptyRecipe, { partialAnswer: null }),
    ).rejects.toThrow();
  });

  it('AC-2 determinism: same startedAt → same expected ScaleDegree', async () => {
    // Pin Date.now so both calls use the same seed for mulberry32.
    const FIXED_TIME = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(FIXED_TIME);

    const result1 = await scaleDegreeMode.run(RECIPE_C_MAJOR, { partialAnswer: null });
    const result2 = await scaleDegreeMode.run(RECIPE_C_MAJOR, { partialAnswer: null });

    vi.restoreAllMocks();

    expect(result1.expected).toEqual(result2.expected);
    expect(result1.startedAt).toBe(FIXED_TIME);
    expect(result2.startedAt).toBe(FIXED_TIME);
  });
});
