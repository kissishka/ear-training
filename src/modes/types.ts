/**
 * Common mode-module shape — S7.1.
 *
 * Each mode module (dictation, sightSinging, intervalRecognition, scaleDegree)
 * exports an object conforming to ModeModule<TExpected, TAnswer>.
 *
 *  - run(recipe, sessionState) → prepares a fresh attempt: picks content,
 *    triggers audio side-effects, and returns the expected answer + timestamp.
 *    Reads sessionState.partialAnswer to support interface-toggle continuity.
 *
 *  - score(expected, answer) → returns 0 | 0.5 | 1 per the mode's rubric.
 */

import type { DrillRecipe } from '../types/recipe';

/** Minimal session-state shape consumed by mode run() functions. */
export interface SessionState {
  /** Partial answer accumulated so far; survives answer-interface toggle. */
  partialAnswer: unknown;
}

/** Return value of a mode's run() call. */
export interface RunResult<TExpected> {
  /** The expected answer — used by score() when the learner submits. */
  expected: TExpected;
  /** ms-epoch timestamp recorded when the attempt began. */
  startedAt: number;
}

/** Every mode module must satisfy this interface. */
export interface ModeModule<TExpected, TAnswer> {
  run(
    recipe: DrillRecipe,
    sessionState: SessionState,
  ): Promise<RunResult<TExpected>>;
  score(expected: TExpected, answer: TAnswer): 0 | 0.5 | 1;
}
