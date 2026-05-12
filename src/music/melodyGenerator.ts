/**
 * Melody generator — AC-2.
 *
 * `generateMelody(recipe, rng)` is a pure function of its arguments.
 * Inject a seeded `Rng` (from `rng.ts`) to get deterministic output.
 */

import { Note as TonalNote } from 'tonal';
import { pitchFor } from './tonality';
import { solfegeFor } from './solfege';
import type { Rng } from './rng';
import type { DrillRecipe, ScaleDegree } from '../types/recipe';
import type { Note } from '../types/note';
import type { GeneratedMelody } from '../types/melody';

/** Inclusive semitone range relative to the tonic at octave 4. */
export interface PitchRangeSemitones {
  min: number;
  max: number;
}

export interface GenerateMelodyOptions {
  /**
   * Allowed pitch range, in semitones relative to the tonic at octave 4.
   * Default: `{ min: 0, max: 11 }` — one octave starting at the tonic.
   *
   * Widening this range causes `generateMelody` to also draw from notes in
   * neighbouring octaves (octaveOffset ∈ {-1, 0, +1}), choosing uniformly
   * across every valid `(scaleDegree, octaveOffset)` pair whose pitch falls
   * within the range.
   */
  pitchRangeSemitones?: PitchRangeSemitones;
}

const DEFAULT_PITCH_RANGE: PitchRangeSemitones = { min: 0, max: 11 };
const OCTAVE_OFFSETS = [-1, 0, 1] as const;

/**
 * Wider melodic range used by the sight-singing and dictation modes — five
 * semitones below the tonic ("sol / la below the low do") up to five above
 * the keyboard's top note ("re / mi above the high do").
 */
export const WIDE_MELODY_RANGE: PitchRangeSemitones = { min: -5, max: 16 };

/** Note name used when a recipe omits lowNote (G3 → -5 from C4). */
export const DEFAULT_LOW_NOTE = 'G3';
/** Note name used when a recipe omits highNote (E5 → +16 from C4). */
export const DEFAULT_HIGH_NOTE = 'E5';

/**
 * Convert recipe lowNote/highNote into a `PitchRangeSemitones` relative to
 * the tonic at octave 4. Returns null if the recipe has neither field.
 * Throws on unrecognized note names so callers see configuration errors
 * instead of silently degrading to defaults.
 */
export function pitchRangeFromRecipe(recipe: DrillRecipe): PitchRangeSemitones | null {
  const { lowNote, highNote } = recipe;
  if (lowNote === undefined && highNote === undefined) return null;
  const low = lowNote ?? DEFAULT_LOW_NOTE;
  const high = highNote ?? DEFAULT_HIGH_NOTE;
  const lowMidi = TonalNote.midi(low);
  const highMidi = TonalNote.midi(high);
  if (lowMidi === null || lowMidi === undefined) {
    throw new Error(`pitchRangeFromRecipe: invalid lowNote "${low}"`);
  }
  if (highMidi === null || highMidi === undefined) {
    throw new Error(`pitchRangeFromRecipe: invalid highNote "${high}"`);
  }
  const tonicMidi = pitchFor(recipe.tonic, { degree: 1, alteration: 'natural' }, 0);
  return { min: lowMidi - tonicMidi, max: highMidi - tonicMidi };
}

interface Choice {
  scaleDegree: ScaleDegree;
  octaveOffset: number;
}

/** Enumerate every (scaleDegree, octaveOffset) pair whose pitch lies in range. */
function buildChoices(
  tonic: string,
  allowedScaleDegrees: readonly ScaleDegree[],
  range: PitchRangeSemitones,
): Choice[] {
  const tonicMidi = pitchFor(tonic, { degree: 1, alteration: 'natural' }, 0);
  const choices: Choice[] = [];
  for (const scaleDegree of allowedScaleDegrees) {
    for (const octaveOffset of OCTAVE_OFFSETS) {
      const semitones = pitchFor(tonic, scaleDegree, octaveOffset) - tonicMidi;
      if (semitones >= range.min && semitones <= range.max) {
        choices.push({ scaleDegree, octaveOffset });
      }
    }
  }
  return choices;
}

/**
 * Generate a melody that:
 * - has exactly `recipe.length` notes
 * - picks each note uniformly at random from every (scaleDegree, octaveOffset)
 *   pair whose pitch falls within `options.pitchRangeSemitones`
 * - is a pure function of `(recipe, rng, options)` — given the same inputs
 *   the output is byte-identical across runs (AC-2 determinism)
 *
 * Throws if `recipe.allowedScaleDegrees` is empty or if no allowed scale
 * degree can produce a pitch within the requested range.
 */
export function generateMelody(
  recipe: DrillRecipe,
  rng: Rng,
  options: GenerateMelodyOptions = {},
): GeneratedMelody {
  const { tonic, allowedScaleDegrees, length } = recipe;
  const range = options.pitchRangeSemitones ?? DEFAULT_PITCH_RANGE;

  if (allowedScaleDegrees.length === 0) {
    throw new Error('generateMelody: recipe.allowedScaleDegrees must be non-empty');
  }

  const choices = buildChoices(tonic, allowedScaleDegrees, range);
  if (choices.length === 0) {
    throw new Error(
      'generateMelody: no allowed scale degree produces a pitch within pitchRangeSemitones',
    );
  }

  const melody: Note[] = [];
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rng() * choices.length);
    const choice = choices[idx];

    if (choice === undefined) {
      throw new RangeError(`Unexpected undefined choice at index ${idx}`);
    }

    melody.push({
      pitch: pitchFor(tonic, choice.scaleDegree, choice.octaveOffset),
      scaleDegree: choice.scaleDegree,
      solfege: solfegeFor(choice.scaleDegree),
    });
  }
  return melody;
}
