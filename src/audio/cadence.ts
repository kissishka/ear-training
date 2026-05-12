/**
 * Cadence player — establishes key before scale-degree prompts.
 *
 * Major: I – IV – V – I  (all major triads)
 * Minor: i – iv – V – i  (minor tonic/subdominant, major dominant — harmonic minor)
 */
import * as Tone from 'tone';
import { Note as TonalNote } from 'tonal';
import type { ModeName } from '../types/recipe';
import { getInstrument } from './synth';

// Semitone intervals above a chord root for each triad quality
const MAJOR_TRIAD = [0, 4, 7] as const;
const MINOR_TRIAD = [0, 3, 7] as const;

interface CadenceChord {
  /** Semitones above the tonic for this chord's root */
  rootOffset: number;
  offsets: readonly number[];
}

/** Returns the four chord definitions for the cadence. */
function cadenceChords(mode: ModeName): CadenceChord[] {
  if (mode === 'major') {
    return [
      { rootOffset: 0, offsets: MAJOR_TRIAD }, // I
      { rootOffset: 5, offsets: MAJOR_TRIAD }, // IV
      { rootOffset: 7, offsets: MAJOR_TRIAD }, // V
      { rootOffset: 0, offsets: MAJOR_TRIAD }, // I
    ];
  }
  return [
    { rootOffset: 0, offsets: MINOR_TRIAD }, // i
    { rootOffset: 5, offsets: MINOR_TRIAD }, // iv
    { rootOffset: 7, offsets: MAJOR_TRIAD }, // V  (raised 7th — harmonic minor)
    { rootOffset: 0, offsets: MINOR_TRIAD }, // i
  ];
}

/**
 * Pure function: compute the MIDI pitch arrays for each of the four cadence chords.
 * Exported for unit testing.
 *
 * Example — C major:  [[60,64,67], [65,69,72], [67,71,74], [60,64,67]]
 * Example — A minor:  [[69,72,76], [74,77,81], [76,80,83], [69,72,76]]  (80 = Ab5 per tonal)
 *
 * @param tonic - Root note name without octave, e.g. 'C', 'A', 'F#'
 * @param mode  - 'major' or 'minor'
 */
export function buildCadenceMidi(tonic: string, mode: ModeName): number[][] {
  const rootMidi = TonalNote.midi(`${tonic}4`);
  if (rootMidi === null || rootMidi === undefined) {
    throw new Error(`Unknown tonic: "${tonic}"`);
  }
  return cadenceChords(mode).map(({ rootOffset, offsets }) => {
    const chordRoot = rootMidi + rootOffset;
    return [...offsets].map((semitones) => chordRoot + semitones);
  });
}

/** Duration each chord is held */
const CHORD_DURATION = '2n';
/** Gap between chord onsets in seconds (~dotted-quarter at 92 bpm) */
const CHORD_ONSET_GAP_S = 0.65;

/**
 * Play a four-chord cadence in the given tonic to establish the key.
 * Requires initAudio() to have been called from a user gesture first.
 *
 * @returns Promise that resolves when the cadence has finished playing.
 */
export function playCadence(tonic: string, mode: ModeName): Promise<void> {
  return new Promise<void>((resolve) => {
    const chords = buildCadenceMidi(tonic, mode);
    const synth = getInstrument();
    const now = Tone.now();

    chords.forEach((midiPitches, i) => {
      const noteNames = midiPitches
        .map((m) => TonalNote.fromMidi(m))
        .filter((n): n is string => n !== null && n !== undefined);
      synth.triggerAttackRelease(noteNames, CHORD_DURATION, now + i * CHORD_ONSET_GAP_S);
    });

    const totalMs = chords.length * CHORD_ONSET_GAP_S * 1000;
    setTimeout(resolve, totalMs);
  });
}

/** Duration the pre-roll triad is held */
const PRE_ROLL_CHORD_DURATION = '2n';
/** Approximate seconds for the chord duration at Tone's default tempo */
const PRE_ROLL_CHORD_DURATION_S = 1.0;
/** Silence after the chord before the caller's audio begins */
const PRE_ROLL_TAIL_PAUSE_S = 0.35;

/**
 * Pure function: compute the MIDI pitches for the I (tonic) triad —
 * root, third, fifth — above a given tonic (octave 4). The third is
 * major or minor depending on the mode.
 *
 * Example — C major: [60, 64, 67]  (C4, E4, G4)
 * Example — A minor: [69, 72, 76]  (A4, C5, E5)
 */
export function buildTonicTriadMidi(tonic: string, mode: ModeName): number[] {
  const rootMidi = TonalNote.midi(`${tonic}4`);
  if (rootMidi === null || rootMidi === undefined) {
    throw new Error(`Unknown tonic: "${tonic}"`);
  }
  const triad = mode === 'major' ? MAJOR_TRIAD : MINOR_TRIAD;
  return [...triad].map((semitones) => rootMidi + semitones);
}

/**
 * Play the I (tonic) chord as a block triad — a key-establishing pre-roll
 * before a dictation melody.
 * Requires initAudio() to have been called from a user gesture first.
 *
 * @returns Promise that resolves after the chord has had a brief tail pause,
 *          so the caller can chain a melody immediately without overlap.
 */
export function playTonicTriad(tonic: string, mode: ModeName): Promise<void> {
  return new Promise<void>((resolve) => {
    const midiPitches = buildTonicTriadMidi(tonic, mode);
    const synth = getInstrument();
    const now = Tone.now();

    const noteNames = midiPitches
      .map((m) => TonalNote.fromMidi(m))
      .filter((n): n is string => typeof n === 'string' && n.length > 0);
    synth.triggerAttackRelease(noteNames, PRE_ROLL_CHORD_DURATION, now);

    const totalMs = (PRE_ROLL_CHORD_DURATION_S + PRE_ROLL_TAIL_PAUSE_S) * 1000;
    setTimeout(resolve, totalMs);
  });
}
