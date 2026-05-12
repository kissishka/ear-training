/**
 * Movable-do solfege mapping — hand-rolled lookup table.
 *
 * Alteration is major-relative (see tonality.ts for the convention).
 *
 * Natural diatonic syllables:
 *   1→do  2→re  3→mi  4→fa  5→sol  6→la  7→ti
 *
 * Chromatic (flat) syllables listed in spec:
 *   ♭2→ra  ♭3→me  ♭5→se  ♭6→le  ♭7→te
 *
 * Sharp syllables (standard movable-do):
 *   ♯1→di  ♯2→ri  ♯4→fi  ♯5→si  ♯6→li
 *
 * Enharmonically equivalent/unusual combos (♭1, ♯3, ♭4, ♯7) are defined
 * for completeness using nearest-neighbor conventions.
 */

import type { ScaleDegree } from '../types/recipe';

// Indexed by [degree - 1][alteration index: 0=flat, 1=natural, 2=sharp]
const SOLFEGE_TABLE: readonly [string, string, string][] = [
  ['de',  'do',  'di' ],  // degree 1 (♭1=de, 1=do, ♯1=di)
  ['ra',  're',  'ri' ],  // degree 2 (♭2=ra, 2=re, ♯2=ri)
  ['me',  'mi',  'fi' ],  // degree 3 (♭3=me, 3=mi, ♯3≈fi)
  ['mi',  'fa',  'fi' ],  // degree 4 (♭4≈mi, 4=fa, ♯4=fi)
  ['se',  'sol', 'si' ],  // degree 5 (♭5=se, 5=sol, ♯5=si)
  ['le',  'la',  'li' ],  // degree 6 (♭6=le, 6=la, ♯6=li)
  ['te',  'ti',  'di' ],  // degree 7 (♭7=te, 7=ti, ♯7≈di)
];

const ALTERATION_INDEX = { flat: 0, natural: 1, sharp: 2 } as const;

/**
 * Returns the solfege syllable for a given scale degree + alteration.
 *
 * Uses the major-relative alteration convention from `tonality.ts`.
 * In a major recipe, all 7 diatonic notes yield do/re/mi/fa/sol/la/ti.
 * In a natural minor recipe, degrees 3/6/7 have alteration 'flat' and
 * yield me/le/te respectively.
 */
export function solfegeFor(degree: ScaleDegree): string {
  const row = SOLFEGE_TABLE[degree.degree - 1];
  if (row === undefined) {
    throw new RangeError(`Invalid degree: ${degree.degree}`);
  }
  const syllable = row[ALTERATION_INDEX[degree.alteration]];
  // syllable is typed as string due to ALTERATION_INDEX lookup — safe cast:
  return syllable as string;
}
