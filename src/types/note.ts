import type { ScaleDegree } from './recipe';

export interface Note {
  pitch: number;       // MIDI 0..127
  scaleDegree: ScaleDegree;
  solfege: string;     // 'do', 're', 'mi', 'fa', 'sol', 'la', 'ti' (+ chromatic: ra, me, se, le, te)
}
