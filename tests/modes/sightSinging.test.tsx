/**
 * tests/modes/sightSinging.test.tsx
 *
 * Unit tests for the sight-singing mode (Task #8).
 *
 * Covers:
 *  - scoreSightSinging: correct→1, partial→0.5, wrong→0
 *  - sightSingingMode.run(): generates melody, calls playCadence, NOT playMelody
 *  - SightSingingView component:
 *      · "Play reference" is disabled before verdict (R6 mitigation)
 *      · "Play reference" is enabled after any verdict is submitted
 *      · Each verdict button calls onComplete with the correct verdict string
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { scoreSightSinging, sightSingingMode } from '../../src/modes/sightSinging';
import SightSingingView from '../../src/components/SightSingingView';
import type { DrillRecipe } from '../../src/types/recipe';
import type { GeneratedMelody } from '../../src/types/melody';

// ---------------------------------------------------------------------------
// Mock audio — prevents Tone.js from crashing in jsdom
// ---------------------------------------------------------------------------

vi.mock('../../src/audio/cadence', () => ({
  playCadence: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../src/audio/player', () => ({
  playNote: vi.fn(),
  playMelody: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../src/audio/synth', () => ({
  getInstrument: vi.fn(() => ({ triggerAttackRelease: vi.fn() })),
  initAudio: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Mock VexFlow — prevents SVG renderer from crashing in jsdom
// ---------------------------------------------------------------------------

vi.mock('vexflow', () => {
  const MockRenderer = vi.fn().mockImplementation(() => ({
    resize: vi.fn(),
    getContext: vi.fn().mockReturnValue({}),
  }));
  Object.defineProperty(MockRenderer, 'Backends', { value: { SVG: 1 } });

  return {
    Renderer: MockRenderer,
    Stave: vi.fn().mockImplementation(() => ({
      addClef: vi.fn().mockReturnThis(),
      addKeySignature: vi.fn().mockReturnThis(),
      setContext: vi.fn().mockReturnThis(),
      draw: vi.fn(),
      getWidth: vi.fn().mockReturnValue(380),
    })),
    StaveNote: vi.fn().mockImplementation(() => ({
      addModifier: vi.fn().mockReturnThis(),
    })),
    Voice: vi.fn().mockImplementation(() => ({
      addTickables: vi.fn().mockReturnThis(),
      draw: vi.fn(),
    })),
    Formatter: vi.fn().mockImplementation(() => ({
      joinVoices: vi.fn().mockReturnThis(),
      format: vi.fn().mockReturnThis(),
    })),
    Accidental: vi.fn().mockImplementation(() => ({})),
  };
});

// Ensure DOM is cleaned up between tests (required when Vitest globals are off)
afterEach(cleanup);

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const RECIPE: DrillRecipe = {
  id: 'test-sight',
  tonic: 'C',
  mode: 'major',
  length: 4,
  allowedScaleDegrees: [
    { degree: 1, alteration: 'natural' },
    { degree: 3, alteration: 'natural' },
    { degree: 5, alteration: 'natural' },
  ],
  clef: 'treble',
  createdAt: 0,
};

const MELODY: GeneratedMelody = [
  { pitch: 60, scaleDegree: { degree: 1, alteration: 'natural' }, solfege: 'do' },
  { pitch: 64, scaleDegree: { degree: 3, alteration: 'natural' }, solfege: 'mi' },
  { pitch: 67, scaleDegree: { degree: 5, alteration: 'natural' }, solfege: 'sol' },
  { pitch: 60, scaleDegree: { degree: 1, alteration: 'natural' }, solfege: 'do' },
];

// ---------------------------------------------------------------------------
// scoreSightSinging
// ---------------------------------------------------------------------------

describe('scoreSightSinging', () => {
  it('"correct" verdict → 1', () => {
    expect(scoreSightSinging(MELODY, 'correct')).toBe(1);
  });

  it('"partial" verdict → 0.5', () => {
    expect(scoreSightSinging(MELODY, 'partial')).toBe(0.5);
  });

  it('"wrong" verdict → 0', () => {
    expect(scoreSightSinging(MELODY, 'wrong')).toBe(0);
  });

  it('score is independent of the melody content (self-rated)', () => {
    const empty: GeneratedMelody = [];
    expect(scoreSightSinging(empty, 'correct')).toBe(1);
    expect(scoreSightSinging(empty, 'partial')).toBe(0.5);
    expect(scoreSightSinging(empty, 'wrong')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// sightSingingMode.score — delegates to scoreSightSinging
// ---------------------------------------------------------------------------

describe('sightSingingMode.score', () => {
  it('returns 1 for "correct"', () => {
    expect(sightSingingMode.score(MELODY, 'correct')).toBe(1);
  });

  it('returns 0.5 for "partial"', () => {
    expect(sightSingingMode.score(MELODY, 'partial')).toBe(0.5);
  });

  it('returns 0 for "wrong"', () => {
    expect(sightSingingMode.score(MELODY, 'wrong')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// sightSingingMode.run()
// ---------------------------------------------------------------------------

describe('sightSingingMode.run', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a GeneratedMelody with the correct length', async () => {
    const result = await sightSingingMode.run(RECIPE, { partialAnswer: null });
    expect(result.expected).toHaveLength(RECIPE.length);
  });

  it('every note in the melody comes from allowedScaleDegrees', async () => {
    const result = await sightSingingMode.run(RECIPE, { partialAnswer: null });
    for (const note of result.expected) {
      expect(RECIPE.allowedScaleDegrees).toContainEqual(note.scaleDegree);
    }
  });

  it('records startedAt as a ms-epoch timestamp', async () => {
    const before = Date.now();
    const result = await sightSingingMode.run(RECIPE, { partialAnswer: null });
    const after = Date.now();
    expect(result.startedAt).toBeGreaterThanOrEqual(before);
    expect(result.startedAt).toBeLessThanOrEqual(after);
  });

  it('calls playCadence to establish the key', async () => {
    const { playCadence } = await import('../../src/audio/cadence');
    await sightSingingMode.run(RECIPE, { partialAnswer: null });
    expect(playCadence).toHaveBeenCalledWith('C', 'major');
  });

  it('does NOT call playMelody — learner must sight-sing from notation', async () => {
    const { playMelody } = await import('../../src/audio/player');
    await sightSingingMode.run(RECIPE, { partialAnswer: null });
    expect(playMelody).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// SightSingingView — R6 Play-reference gate
// ---------------------------------------------------------------------------

describe('SightSingingView — Play reference disabled until verdict (R6)', () => {
  it('is disabled before any verdict is submitted', () => {
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /play reference/i });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });

  it('is enabled after "Correct" verdict', () => {
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /correct/i }));
    const btn = screen.getByRole('button', { name: /play reference/i });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it('is enabled after "Partial" verdict', () => {
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /partial/i }));
    const btn = screen.getByRole('button', { name: /play reference/i });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it('is enabled after "Wrong" verdict', () => {
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /wrong/i }));
    const btn = screen.getByRole('button', { name: /play reference/i });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// SightSingingView — verdict → onComplete mapping
// ---------------------------------------------------------------------------

describe('SightSingingView — verdict calls onComplete with correct value', () => {
  it('clicking "Correct" calls onComplete("correct")', () => {
    const onComplete = vi.fn();
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /correct/i }));
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith('correct');
  });

  it('clicking "Partial" calls onComplete("partial")', () => {
    const onComplete = vi.fn();
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /partial/i }));
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith('partial');
  });

  it('clicking "Wrong" calls onComplete("wrong")', () => {
    const onComplete = vi.fn();
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /wrong/i }));
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith('wrong');
  });
});

// ---------------------------------------------------------------------------
// SightSingingView — framing copy
// ---------------------------------------------------------------------------

describe('SightSingingView — framing copy', () => {
  it('shows "you sang aloud — how did it feel?"', () => {
    render(<SightSingingView melody={MELODY} recipe={RECIPE} onComplete={vi.fn()} />);
    expect(screen.getByText(/you sang aloud/i, { selector: 'p' })).toBeTruthy();
  });
});
