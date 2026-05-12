/**
 * Scale-degree mode — S7.5.
 *
 * Flow per attempt:
 *   1. Pick one ScaleDegree at random from recipe.allowedScaleDegrees.
 *   2. Play the cadence (establishes tonic) via playCadence.
 *   3. Play the single note via playNote.
 *   4. Return { expected: ScaleDegree, startedAt }.
 *
 * Scoring (AC-4 / Critic Required Change L):
 *   scoreScaleDegree returns 1 ONLY when BOTH degree AND alteration match.
 *   A correct degree with the wrong alteration scores 0 — not partial credit.
 */

import { playCadence } from '../audio/cadence';
import { playNote } from '../audio/player';
import { pitchFor } from '../music/tonality';
import { pitchRangeFromRecipe } from '../music/melodyGenerator';
import { mulberry32 } from '../music/rng';
import type { DrillRecipe, ScaleDegree } from '../types/recipe';
import type { ModeModule, RunResult, SessionState } from './types';

const OCTAVE_OFFSETS = [-2, -1, 0, 1, 2] as const;

// ---------------------------------------------------------------------------
// Scoring — exported for unit testing
// ---------------------------------------------------------------------------

/**
 * Score a scale-degree answer.
 *
 * Returns 1 if and only if BOTH `degree` (1–7) AND `alteration`
 * ('flat'|'natural'|'sharp') match exactly. Otherwise returns 0.
 *
 * Negative-path contract (Critic Required Change L):
 *   Wrong alteration with correct degree → 0 (not partial credit).
 */
export function scoreScaleDegree(
  expected: ScaleDegree,
  answer: ScaleDegree,
): 0 | 0.5 | 1 {
  if (expected.degree === answer.degree && expected.alteration === answer.alteration) {
    return 1;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// run() helper — pick a random note from allowedScaleDegrees
// ---------------------------------------------------------------------------

function pickRandom<T>(arr: readonly T[], rng: () => number): T {
  if (arr.length === 0) {
    throw new Error('scaleDegree.run: recipe.allowedScaleDegrees must be non-empty');
  }
  const idx = Math.floor(rng() * arr.length);
  // Safe: idx is in [0, arr.length − 1]; the cast handles noUncheckedIndexedAccess
  return arr[idx] as T;
}

// ---------------------------------------------------------------------------
// Mode module
// ---------------------------------------------------------------------------

interface DegreePitchChoice {
  scaleDegree: ScaleDegree;
  pitch: number;
}

/**
 * Enumerate (degree, octaveOffset) pairs whose pitch falls inside `range`.
 * Used only when a recipe has explicit lowNote/highNote.
 */
function buildPitchedChoices(
  recipe: DrillRecipe,
  range: { min: number; max: number },
): DegreePitchChoice[] {
  const tonicMidi = pitchFor(recipe.tonic, { degree: 1, alteration: 'natural' }, 0);
  const choices: DegreePitchChoice[] = [];
  for (const scaleDegree of recipe.allowedScaleDegrees) {
    for (const octaveOffset of OCTAVE_OFFSETS) {
      const pitch = pitchFor(recipe.tonic, scaleDegree, octaveOffset);
      const semitones = pitch - tonicMidi;
      if (semitones >= range.min && semitones <= range.max) {
        choices.push({ scaleDegree, pitch });
      }
    }
  }
  return choices;
}

async function run(
  recipe: DrillRecipe,
  _sessionState: SessionState,
): Promise<RunResult<ScaleDegree>> {
  const startedAt = Date.now();
  const rng = mulberry32(startedAt);

  const range = pitchRangeFromRecipe(recipe);
  let scaleDegree: ScaleDegree;
  let pitch: number;
  if (range) {
    const choices = buildPitchedChoices(recipe, range);
    if (choices.length === 0) {
      throw new Error(
        'scaleDegree.run: no allowed degree produces a pitch within the recipe range',
      );
    }
    const choice = pickRandom(choices, rng);
    scaleDegree = choice.scaleDegree;
    pitch = choice.pitch;
  } else {
    scaleDegree = pickRandom(recipe.allowedScaleDegrees, rng);
    pitch = pitchFor(recipe.tonic, scaleDegree, 0);
  }

  // Establish key, then present the note
  await playCadence(recipe.tonic, recipe.mode);
  playNote(pitch);

  return { expected: scaleDegree, startedAt };
}

function score(expected: ScaleDegree, answer: ScaleDegree): 0 | 0.5 | 1 {
  return scoreScaleDegree(expected, answer);
}

export const scaleDegreeMode: ModeModule<ScaleDegree, ScaleDegree> = {
  run,
  score,
};
