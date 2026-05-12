/**
 * Interval helpers.
 *
 * `tonal` import surface: `Note.fromMidi` + `Interval.distance` only.
 */

import { Note, Interval } from 'tonal';

import type { Note as MusicNote } from '../types/note';

export type Direction = 'ascending' | 'descending' | 'unison';

export interface IntervalResult {
  /** Tonal interval name, e.g. '3M', '4P', '8P'. Always a positive / absolute name. */
  name: string;
  direction: Direction;
}

/**
 * Computes the named interval and direction between two notes.
 *
 * - `name` is the absolute interval name as returned by `tonal.Interval.distance`
 *   (e.g. '2m', '3M', '5P', '8P'), with the leading minus stripped.
 * - `direction` is derived from the MIDI pitch values:
 *   - 'ascending'  — b.pitch > a.pitch
 *   - 'descending' — b.pitch < a.pitch
 *   - 'unison'     — b.pitch === a.pitch
 */
export function intervalBetween(a: MusicNote, b: MusicNote): IntervalResult {
  const nameA = Note.fromMidi(a.pitch);
  const nameB = Note.fromMidi(b.pitch);
  const raw = Interval.distance(nameA, nameB);

  const direction: Direction =
    b.pitch > a.pitch ? 'ascending'
    : b.pitch < a.pitch ? 'descending'
    : 'unison';

  // Strip leading '-' to get the absolute interval name.
  const name = raw.startsWith('-') ? raw.slice(1) : raw;

  return { name, direction };
}
