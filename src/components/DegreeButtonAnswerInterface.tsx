import { pitchFor, scaleFor } from '../music/tonality';
import { playNote } from '../audio/player';
import { degreeLabel } from '../music/degreeLabel';
import { WIDE_MELODY_RANGE } from '../music/melodyGenerator';
import type { ModeName, ScaleDegree } from '../types/recipe';

export interface DegreeButtonAnswerInterfaceProps {
  tonic: string;
  mode: ModeName;
  /** Recipe-restricted degrees. If omitted, falls back to the diatonic scale for the mode. */
  allowedDegrees?: readonly ScaleDegree[];
  onAnswer: (degree: ScaleDegree, midiOffsetFromTonic: number) => void;
}

interface Button {
  degree: ScaleDegree;
  octaveOffset: number;
  midiOffsetFromTonic: number;
  label: string;
}

const OCTAVE_OFFSETS = [1, 0, -1] as const;

function buildRow(
  tonic: string,
  degrees: readonly ScaleDegree[],
  octaveOffset: number,
): Button[] {
  const tonicMidi = pitchFor(tonic, { degree: 1, alteration: 'natural' }, 0);
  const buttons: Button[] = [];
  for (const d of degrees) {
    const midi = pitchFor(tonic, d, octaveOffset);
    const off = midi - tonicMidi;
    if (off < WIDE_MELODY_RANGE.min || off > WIDE_MELODY_RANGE.max) continue;
    const suffix = octaveOffset > 0 ? '↑' : octaveOffset < 0 ? '↓' : '';
    buttons.push({
      degree: d,
      octaveOffset,
      midiOffsetFromTonic: off,
      label: `${degreeLabel(d)}${suffix}`,
    });
  }
  return buttons.sort((a, b) => a.midiOffsetFromTonic - b.midiOffsetFromTonic);
}

export default function DegreeButtonAnswerInterface({
  tonic,
  mode,
  allowedDegrees,
  onAnswer,
}: DegreeButtonAnswerInterfaceProps) {
  const degrees: readonly ScaleDegree[] =
    allowedDegrees && allowedDegrees.length > 0 ? allowedDegrees : scaleFor(tonic, mode);

  const rows = OCTAVE_OFFSETS.map((o) => buildRow(tonic, degrees, o)).filter(
    (row) => row.length > 0,
  );

  function handleClick(b: Button) {
    const midi = pitchFor(tonic, b.degree, b.octaveOffset);
    playNote(midi);
    onAnswer(b.degree, b.midiOffsetFromTonic);
  }

  return (
    <div
      role="group"
      aria-label="Scale degree buttons"
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      {rows.map((row, rowIdx) => (
        <div key={rowIdx} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {row.map((b) => {
            const isHome = b.octaveOffset === 0;
            const cls = isHome
              ? 'degree-btn degree-btn-home'
              : 'degree-btn degree-btn-octave';
            return (
              <button
                key={`${b.degree.degree}-${b.degree.alteration}-${b.octaveOffset}`}
                type="button"
                className={cls}
                aria-label={`Scale degree ${b.label}`}
                onClick={() => handleClick(b)}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
