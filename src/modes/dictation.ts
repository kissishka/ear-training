/**
 * Dictation mode module — Phase 7a (Task #7).
 *
 * run()   — generates a fresh melody from the recipe, plays it, and returns
 *           the expected Note[].
 * score() — returns 1 iff every answered MIDI pitch matches the expected
 *           pitch (AC-4 Dictation scoring rubric); otherwise 0.
 *           Rhythm is ignored.
 *
 * `scoreDictation` is exported separately so tests can call it directly
 * without triggering audio side-effects.
 */
import { playMelody } from '../audio/player';
import { playTonicTriad } from '../audio/cadence';
import {
  generateMelody,
  pitchRangeFromRecipe,
  WIDE_MELODY_RANGE,
} from '../music/melodyGenerator';
import { mulberry32 } from '../music/rng';
import type { ModeModule, RunResult, SessionState } from './types';
import type { DrillRecipe } from '../types/recipe';
import type { Note } from '../types/note';
import type { GeneratedMelody } from '../types/melody';

/**
 * Score a dictation attempt.
 *
 * Returns 1 only if `answer` has the same length as `expected` AND every
 * answered MIDI pitch matches the corresponding expected pitch.
 * Returns 0 for any mismatch, length difference, or empty answer.
 * Never returns 0.5 (dictation is all-or-nothing per AC-4).
 */
export function scoreDictation(expected: Note[], answer: Note[]): 0 | 0.5 | 1 {
  if (answer.length === 0 || answer.length !== expected.length) return 0;
  for (let i = 0; i < expected.length; i++) {
    const exp = expected[i];
    const ans = answer[i];
    if (exp === undefined || ans === undefined || exp.pitch !== ans.pitch) return 0;
  }
  return 1;
}

export const dictationModule: ModeModule<GeneratedMelody, Note[]> = {
  async run(
    recipe: DrillRecipe,
    _sessionState: SessionState,
  ): Promise<RunResult<GeneratedMelody>> {
    const startedAt = Date.now();
    const rng = mulberry32(startedAt);
    const melody = generateMelody(recipe, rng, {
      pitchRangeSemitones: pitchRangeFromRecipe(recipe) ?? WIDE_MELODY_RANGE,
    });
    await playTonicTriad(recipe.tonic, recipe.mode);
    await playMelody(melody);
    return { expected: melody, startedAt };
  },

  score(expected: GeneratedMelody, answer: Note[]): 0 | 0.5 | 1 {
    return scoreDictation(expected, answer);
  },
};
