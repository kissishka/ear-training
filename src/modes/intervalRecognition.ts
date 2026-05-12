/**
 * Interval Recognition mode — Phase 7c (Task #9).
 *
 * Flow: pick two adjacent notes from the melody → play them →
 *       learner answers { name, direction } via a labeled picker.
 *
 * Scoring (AC-4 Interval rubric):
 *   scoreInterval returns 1 if and only if BOTH name AND direction match;
 *   0 otherwise.
 */
import { generateMelody, pitchRangeFromRecipe } from '../music/melodyGenerator';
import { intervalBetween } from '../music/intervals';
import type { IntervalResult, Direction } from '../music/intervals';
import type { DrillRecipe } from '../types/recipe';
import type { GeneratedMelody } from '../types/melody';
import type { Note } from '../types/note';
import type { ModeModule, SessionState, RunResult } from './types';
import { playMelody } from '../audio/player';
import { mulberry32 } from '../music/rng';

// Re-export so callers don't need to reach into music/intervals directly.
export type { Direction };

/** The learner's answer and the expected value for an interval attempt. */
export type IntervalAnswer = IntervalResult; // { name: string; direction: Direction }

/** Extended run result — includes melody and pair location for the attempt log. */
export interface IntervalRunResult extends RunResult<IntervalAnswer> {
  /** Full generated melody for this attempt (used in the attempt log). */
  melody: GeneratedMelody;
  /** Index of the first note in the selected adjacent pair. */
  pairIndex: number;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/**
 * Score an interval recognition attempt.
 *
 * Returns `1` only when BOTH `name` AND `direction` match the expected value.
 * Returns `0` if either field mismatches (or both mismatch).
 *
 * AC-4 Interval scoring rubric — Critic Required Change.
 *
 * @param expected  Correct interval computed from the two played notes.
 * @param answer    Learner's selection from the labeled picker.
 */
export function scoreInterval(
  expected: IntervalAnswer,
  answer: IntervalAnswer,
): 0 | 0.5 | 1 {
  if (expected.name === answer.name && expected.direction === answer.direction) {
    return 1;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Note-pair selection
// ---------------------------------------------------------------------------

/**
 * Pick a random pair of adjacent notes from the melody.
 * Returns null only if the melody has fewer than 2 notes.
 */
function selectPair(
  melody: GeneratedMelody,
  rng: () => number,
): { pair: [Note, Note]; pairIndex: number } | null {
  if (melody.length < 2) return null;
  const maxIdx = melody.length - 2;
  const idx = Math.floor(rng() * (maxIdx + 1));
  const a = melody[idx];
  const b = melody[idx + 1];
  if (!a || !b) return null;
  return { pair: [a, b], pairIndex: idx };
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

/**
 * Run one interval recognition attempt.
 *
 * - Uses `sessionState.currentMelody` if the caller supplies one (e.g. after
 *   an answer-interface toggle), otherwise generates a fresh melody.
 * - Selects a random adjacent note pair, computes the expected interval, and
 *   plays those two notes via player.playMelody.
 *
 * @throws if the melody has fewer than 2 notes.
 */
export async function run(
  recipe: DrillRecipe,
  sessionState: SessionState & { currentMelody?: GeneratedMelody },
): Promise<IntervalRunResult> {
  const startedAt = Date.now();
  const rng = mulberry32(startedAt);

  const recipeRange = pitchRangeFromRecipe(recipe);
  const melody: GeneratedMelody =
    sessionState.currentMelody ??
    generateMelody(
      recipe,
      rng,
      recipeRange ? { pitchRangeSemitones: recipeRange } : {},
    );

  const selected = selectPair(melody, rng);
  if (!selected) {
    throw new Error(
      'intervalRecognition.run: melody must have at least 2 notes (recipe.length >= 2)',
    );
  }
  const { pair, pairIndex } = selected;
  const expected = intervalBetween(pair[0], pair[1]);

  await playMelody([pair[0], pair[1]]);

  return { expected, startedAt, melody, pairIndex };
}

// ---------------------------------------------------------------------------
// Mode module — conforms to ModeModule<IntervalAnswer, IntervalAnswer>
// ---------------------------------------------------------------------------

export const intervalRecognitionMode: ModeModule<IntervalAnswer, IntervalAnswer> = {
  run: (recipe, sessionState) => run(recipe, sessionState),
  score: scoreInterval,
};
