/**
 * Hand-rolled diatonic mapping — Architect Required Change 1.
 *
 * `tonal` is imported ONLY for `Note.midi` and `Note.fromMidi` conversions.
 * All scale-degree/pitch math is computed from literal interval-pattern arrays.
 *
 * Alteration convention (major-relative):
 *   - 'natural' = exactly the major scale's position for that degree
 *   - 'flat'    = one semitone below the major position
 *   - 'sharp'   = one semitone above the major position
 *
 * Consequences:
 *   - In a major recipe, all diatonic degrees have alteration 'natural'.
 *   - In a natural minor recipe, degrees 3, 6, 7 have alteration 'flat'
 *     (because they sit one semitone below the major position).
 *   - Chromatic alterations (♯4, ♭2, etc.) use the same scheme regardless
 *     of the recipe's mode.
 */

import { Note } from 'tonal'; // RESTRICTED to Note.midi only

import type { ModeName, ScaleDegree, ScaleDegreeNumber, Alteration } from '../types/recipe';

// ---------------------------------------------------------------------------
// Interval patterns
// ---------------------------------------------------------------------------

/** Semitone steps between adjacent degrees in a major scale: W W H W W W H */
export const MAJOR_STEPS = [2, 2, 1, 2, 2, 2, 1] as const;
/** Semitone steps between adjacent degrees in a natural minor scale: W H W W H W W */
export const MINOR_STEPS = [2, 1, 2, 2, 1, 2, 2] as const;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Semitone offset from the tonic for the given mode and scale degree. */
function getOffset(mode: ModeName, degree: ScaleDegreeNumber): number {
  const steps = mode === 'major' ? MAJOR_STEPS : MINOR_STEPS;
  let offset = 0;
  for (let i = 0; i < degree - 1; i++) {
    offset += steps[i] ?? 0;
  }
  return offset;
}

/** Resolve the tonic note name to a MIDI number at octave 4. Throws on invalid names. */
function tonicMidi(tonic: string): number {
  const midi = Note.midi(`${tonic}4`);
  if (midi === null || midi === undefined) {
    throw new Error(`Invalid tonic note name: "${tonic}"`);
  }
  return midi;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns the 7 diatonic scale degrees for the given mode.
 *
 * The tonic parameter is accepted for a consistent API (and forward-compat
 * with future non-diatonic modes) but does not change the returned degrees:
 * only the mode determines which alterations appear.
 *
 * - major → [{1,natural}, {2,natural}, …, {7,natural}]
 * - minor → [{1,natural}, {2,natural}, {3,flat}, {4,natural}, {5,natural},
 *            {6,flat}, {7,flat}]
 */
export function scaleFor(_tonic: string, mode: ModeName): ScaleDegree[] {
  return ([1, 2, 3, 4, 5, 6, 7] as ScaleDegreeNumber[]).map((deg) => {
    const modeOffset = getOffset(mode, deg);
    const majorOffset = getOffset('major', deg);
    let alteration: Alteration;
    if (modeOffset < majorOffset) {
      alteration = 'flat';
    } else if (modeOffset > majorOffset) {
      alteration = 'sharp';
    } else {
      alteration = 'natural';
    }
    return { degree: deg, alteration };
  });
}

/**
 * Converts a ScaleDegree to a MIDI pitch number.
 *
 * The alteration is applied as a semitone offset relative to the degree's
 * major-scale position:
 *   'flat'    → -1 semitone
 *   'natural' →  0
 *   'sharp'   → +1 semitone
 *
 * @param tonic       Note name without octave, e.g. 'C', 'F#', 'Bb'
 * @param degree      ScaleDegree including alteration
 * @param octaveOffset Shift the result by N octaves (12 semitones each)
 */
export function pitchFor(
  tonic: string,
  degree: ScaleDegree,
  octaveOffset: number,
): number {
  const base = tonicMidi(tonic);
  const naturalOffset = getOffset('major', degree.degree);
  const alterationAdjust =
    degree.alteration === 'flat' ? -1
    : degree.alteration === 'sharp' ? 1
    : 0;
  return base + naturalOffset + alterationAdjust + octaveOffset * 12;
}

/**
 * Given a MIDI pitch and tonic, returns the ScaleDegree (major-relative).
 *
 * The `mode` parameter resolves the single enharmonic ambiguity at the
 * tritone (pitch class 6 relative to the tonic):
 *   - major → {4, sharp}  (raised 4th / fi)
 *   - minor → {5, flat}   (flat 5th / se)
 *
 * All other pitch classes resolve identically for both modes.
 */
export function scaleDegreeOf(
  pitch: number,
  tonic: string,
  mode: ModeName,
): ScaleDegree {
  const base = tonicMidi(tonic);
  const pc = ((pitch - base) % 12 + 12) % 12;

  switch (pc) {
    case 0:  return { degree: 1, alteration: 'natural' };
    case 1:  return { degree: 2, alteration: 'flat' };
    case 2:  return { degree: 2, alteration: 'natural' };
    case 3:  return { degree: 3, alteration: 'flat' };
    case 4:  return { degree: 3, alteration: 'natural' };
    case 5:  return { degree: 4, alteration: 'natural' };
    case 6:  return mode === 'major'
      ? { degree: 4, alteration: 'sharp' }
      : { degree: 5, alteration: 'flat' };
    case 7:  return { degree: 5, alteration: 'natural' };
    case 8:  return { degree: 6, alteration: 'flat' };
    case 9:  return { degree: 6, alteration: 'natural' };
    case 10: return { degree: 7, alteration: 'flat' };
    case 11: return { degree: 7, alteration: 'natural' };
    default: throw new RangeError(`Pitch class out of range: ${pc}`);
  }
}
