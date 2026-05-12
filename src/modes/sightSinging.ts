/**
 * Sight-singing mode — Phase 7b (Task #8).
 *
 * Flow per attempt:
 *   1. Generate a fresh melody from the recipe (seeded from startedAt).
 *   2. Play the cadence to establish the key.
 *   3. Return { expected: melody, startedAt }.
 *      The melody is shown on the staff READ-ONLY by the UI layer;
 *      it is NOT played here — the learner must sight-sing from notation.
 *
 * Scoring (self-rated — AC-4 sight-singing rubric):
 *   'correct' → 1   (sang accurately)
 *   'partial' → 0.5 (mostly correct, minor errors)
 *   'wrong'   → 0   (significant errors or could not sing)
 */

import { playCadence } from '../audio/cadence';
import {
  generateMelody,
  pitchRangeFromRecipe,
  WIDE_MELODY_RANGE,
} from '../music/melodyGenerator';
import { mulberry32 } from '../music/rng';
import type { ModeModule, RunResult, SessionState } from './types';
import type { DrillRecipe } from '../types/recipe';
import type { GeneratedMelody } from '../types/melody';

// ---------------------------------------------------------------------------
// Verdict type
// ---------------------------------------------------------------------------

/** Self-rate verdict submitted by the learner after sight-singing. */
export type SightSingingVerdict = 'correct' | 'partial' | 'wrong';

// ---------------------------------------------------------------------------
// Scoring — exported for unit testing
// ---------------------------------------------------------------------------

/**
 * Score a sight-singing attempt.
 *
 * Scoring is entirely self-rated — the learner reports how accurately they
 * sang the displayed melody. The `expected` melody is accepted to satisfy
 * the ModeModule interface but is not compared programmatically.
 *
 *   'correct' → 1   (sang accurately)
 *   'partial' → 0.5 (mostly correct, minor errors)
 *   'wrong'   → 0   (significant errors or could not sing)
 */
export function scoreSightSinging(
  _expected: GeneratedMelody,
  answer: SightSingingVerdict,
): 0 | 0.5 | 1 {
  if (answer === 'correct') return 1;
  if (answer === 'partial') return 0.5;
  return 0;
}

// ---------------------------------------------------------------------------
// Mode module
// ---------------------------------------------------------------------------

async function run(
  recipe: DrillRecipe,
  _sessionState: SessionState,
): Promise<RunResult<GeneratedMelody>> {
  const startedAt = Date.now();
  const rng = mulberry32(startedAt);
  const melody = generateMelody(recipe, rng, {
    pitchRangeSemitones: pitchRangeFromRecipe(recipe) ?? WIDE_MELODY_RANGE,
  });

  // Establish the key — the melody itself is NOT played;
  // the learner must sight-sing from the staff notation.
  await playCadence(recipe.tonic, recipe.mode);

  return { expected: melody, startedAt };
}

function score(
  expected: GeneratedMelody,
  answer: SightSingingVerdict,
): 0 | 0.5 | 1 {
  return scoreSightSinging(expected, answer);
}

export const sightSingingMode: ModeModule<GeneratedMelody, SightSingingVerdict> = {
  run,
  score,
};
