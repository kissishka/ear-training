/**
 * Lazy singleton acoustic-guitar sampler.
 *
 * Uses real recorded guitar samples (nbrosowsky/tonejs-instruments, hosted on
 * GitHub Pages with permissive CORS) loaded into a Tone.Sampler. Pitches not
 * in the sample map are interpolated by the sampler from the nearest sample.
 *
 * IMPORTANT (R1 — iOS Safari): Tone.start() is NEVER called at module load
 * time. initAudio() must be called from a confirmed user-gesture handler
 * (onClick, onKeyDown, touchstart, etc.) before any audio plays. initAudio()
 * also awaits sample download so the first triggerAttackRelease is audible.
 */
import * as Tone from 'tone';

const SAMPLE_BASE_URL =
  'https://nbrosowsky.github.io/tonejs-instruments/samples/guitar-acoustic/';

/**
 * Map of pitch → sample URL.
 * Filenames use 's' for sharps ("Cs4" == C#4) per the upstream package.
 */
const GUITAR_SAMPLES: Record<string, string> = {
  A2: 'A2.mp3',
  'C#3': 'Cs3.mp3',
  'D#3': 'Ds3.mp3',
  'F#3': 'Fs3.mp3',
  A3: 'A3.mp3',
  'C#4': 'Cs4.mp3',
  'D#4': 'Ds4.mp3',
  'F#4': 'Fs4.mp3',
  A4: 'A4.mp3',
  'C#5': 'Cs5.mp3',
};

let _instrument: Tone.Sampler | null = null;

/**
 * Returns the shared guitar sampler, creating it on the first call.
 * No AudioContext is started here — call initAudio() from a user gesture first.
 */
export function getInstrument(): Tone.Sampler {
  if (!_instrument) {
    _instrument = new Tone.Sampler({
      urls: GUITAR_SAMPLES,
      baseUrl: SAMPLE_BASE_URL,
      release: 1.2,
    }).toDestination();
  }
  return _instrument;
}

/**
 * Unlock the Web Audio API context and ensure guitar samples have loaded.
 * Call this exactly once from a user-gesture handler on the home screen's
 * primary CTA or on session entry. Do NOT call at module import time.
 *
 * Safe to call multiple times — Tone.start() is idempotent, and Tone.loaded()
 * resolves immediately once samples are cached.
 */
export async function initAudio(): Promise<void> {
  await Tone.start();
  getInstrument();
  await Tone.loaded();
}
