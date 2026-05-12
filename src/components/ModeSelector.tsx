/**
 * ModeSelector — lets the user choose a PlayerMode before starting a session.
 * Used by SessionPage in the 'mode-select' phase.
 */
import type { PlayerMode } from '../types/attempt';

interface ModeOption {
  mode: PlayerMode;
  label: string;
  desc: string;
  emoji: string;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    mode: 'dictation',
    label: 'Dictation',
    desc: 'Listen to the melody and enter each note.',
    emoji: '🎧',
  },
  {
    mode: 'sightSinging',
    label: 'Sight-singing',
    desc: 'Sing the displayed melody aloud, then self-rate.',
    emoji: '🎤',
  },
  {
    mode: 'intervalRecognition',
    label: 'Interval Recognition',
    desc: 'Identify the interval between two played notes.',
    emoji: '📏',
  },
  {
    mode: 'scaleDegree',
    label: 'Scale Degree',
    desc: 'Identify the scale degree of the single played note.',
    emoji: '🎯',
  },
];

interface ModeSelectorProps {
  onSelect: (mode: PlayerMode) => void;
}

export default function ModeSelector({ onSelect }: ModeSelectorProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {MODE_OPTIONS.map(({ mode, label, desc, emoji }) => (
        <button
          key={mode}
          type="button"
          className="option-card"
          aria-label={label}
          onClick={() => onSelect(mode)}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span style={{ fontSize: '1.4rem', lineHeight: 1, marginTop: 1 }} aria-hidden="true">
              {emoji}
            </span>
            <div>
              <div className="option-card-title">{label}</div>
              <div className="option-card-desc">{desc}</div>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
