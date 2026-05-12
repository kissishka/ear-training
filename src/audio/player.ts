/**
 * Audio playback helpers for melodies and individual notes.
 * Requires initAudio() to have been called from a user gesture before use.
 */
import * as Tone from 'tone';
import { Note as TonalNote } from 'tonal';
import type { GeneratedMelody } from '../types/melody';
import { getInstrument } from './synth';

const DEFAULT_BPM = 100;

export interface PlayOptions {
  /** Tone.js duration string, e.g. '4n', '8n'. Default: '4n' */
  noteDuration?: string;
  /** Beats per minute. Default: 100 */
  bpm?: number;
}

/**
 * Play a single MIDI pitch immediately.
 * @param pitch    MIDI note number (0–127)
 * @param duration Tone.js duration string. Default: '4n'
 */
export function playNote(pitch: number, duration = '4n'): void {
  const name = TonalNote.fromMidi(pitch);
  if (!name) return;
  getInstrument().triggerAttackRelease(name, duration);
}

/**
 * Play all notes in a melody sequentially.
 * @returns Promise that resolves after the last note's estimated end time.
 */
export function playMelody(
  melody: GeneratedMelody,
  opts: PlayOptions = {},
): Promise<void> {
  return new Promise<void>((resolve) => {
    if (melody.length === 0) {
      resolve();
      return;
    }

    const bpm = opts.bpm ?? DEFAULT_BPM;
    const noteDuration = opts.noteDuration ?? '4n';
    const beatDurationS = 60 / bpm;
    const now = Tone.now();
    const synth = getInstrument();

    for (let i = 0; i < melody.length; i++) {
      const note = melody[i];
      if (!note) continue;
      const name = TonalNote.fromMidi(note.pitch);
      if (!name) continue;
      synth.triggerAttackRelease(name, noteDuration, now + i * beatDurationS);
    }

    // Resolve after the last note has had time to finish
    const totalMs = melody.length * beatDurationS * 1000;
    setTimeout(resolve, totalMs);
  });
}
