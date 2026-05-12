/**
 * SightSingingView
 * =================
 * Read-only melody staff + self-rate verdict buttons + "Play reference" button.
 *
 * R6 MITIGATION: "Play reference" is DISABLED until the learner submits a
 * self-rate verdict. Enabling it before rating would let the learner hear
 * the melody before singing, defeating the exercise.
 *
 * UX flow:
 *   1. Learner sees melody on staff (read-only).
 *   2. Learner sings it aloud.
 *   3. Learner clicks Correct / Partial / Wrong → verdict recorded, onComplete called.
 *   4. "Play reference" becomes enabled for post-submission review.
 */

import { useState, useEffect, useRef } from 'react';
import { Renderer, Stave, StaveNote, Voice, Formatter, Accidental } from 'vexflow';
import { Note as TonalNote } from 'tonal';
import { playMelody } from '../audio/player';
import type { GeneratedMelody } from '../types/melody';
import type { DrillRecipe } from '../types/recipe';
import type { SightSingingVerdict } from '../modes/sightSinging';

// ---------------------------------------------------------------------------
// VexFlow pitch helpers
// ---------------------------------------------------------------------------

function midiToVexKey(pitch: number): string {
  const name = TonalNote.fromMidi(pitch) ?? 'C4';
  const match = /^([A-G][#b]?)(\d+)$/.exec(name);
  if (!match) return 'c/4';
  return `${match[1]!.toLowerCase()}/${match[2]}`;
}

function vexAccidental(vexKey: string): string | null {
  const letter = vexKey.split('/')[0] ?? '';
  if (letter.length > 1 && letter.endsWith('#')) return '#';
  if (letter.length > 1 && letter.endsWith('b')) return 'b';
  return null;
}

// ---------------------------------------------------------------------------
// Component props
// ---------------------------------------------------------------------------

export interface SightSingingViewProps {
  melody: GeneratedMelody;
  recipe: DrillRecipe;
  onComplete: (verdict: SightSingingVerdict) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function SightSingingView({
  melody,
  recipe,
  onComplete,
}: SightSingingViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [verdict, setVerdict] = useState<SightSingingVerdict | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const width = Math.max(container.clientWidth || 0, 400);
    const renderer = new Renderer(container, Renderer.Backends.SVG);
    renderer.resize(width, 160);
    const context = renderer.getContext();

    const stave = new Stave(10, 40, width - 20);
    stave.addClef('treble');
    try {
      const keySig = recipe.mode === 'minor' ? `${recipe.tonic}m` : recipe.tonic;
      stave.addKeySignature(keySig);
    } catch {
      // Unrecognised key — render without key signature
    }
    stave.setContext(context).draw();

    if (melody.length > 0) {
      try {
        const staveNotes = melody.map((note) => {
          const key = midiToVexKey(note.pitch);
          const sn = new StaveNote({ keys: [key], duration: 'q' });
          const acc = vexAccidental(key);
          if (acc !== null) {
            sn.addModifier(new Accidental(acc));
          }
          return sn;
        });

        const voice = new Voice({ num_beats: melody.length, beat_value: 4 });
        voice.addTickables(staveNotes);

        new Formatter()
          .joinVoices([voice])
          .format([voice], stave.getWidth() - 60);

        voice.draw(context, stave);
      } catch {
        // VexFlow rendering error — staff remains visible without notes
      }
    }

    return () => {
      container.innerHTML = '';
    };
  }, [melody, recipe]);

  function handleVerdict(v: SightSingingVerdict) {
    setVerdict(v);
    onComplete(v);
  }

  function handlePlayReference() {
    void playMelody(melody);
  }

  const playRefDisabled = verdict === null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        ref={containerRef}
        aria-label="Melody staff"
        className="surface"
        style={{ width: '100%', minHeight: 160, padding: '8px 4px' }}
      />

      <p className="muted" style={{ margin: 0, fontStyle: 'italic', textAlign: 'center' }}>
        you sang aloud — how did it feel?
      </p>

      <div role="group" aria-label="Self-rate your performance" style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => handleVerdict('correct')}
          aria-label="correct"
        >
          ✓ Correct
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handleVerdict('partial')}
          aria-label="partial"
        >
          ~ Partial
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handleVerdict('wrong')}
          aria-label="wrong"
        >
          ✗ Wrong
        </button>
      </div>

      <div style={{ textAlign: 'center' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handlePlayReference}
          disabled={playRefDisabled}
          aria-label="Play reference"
        >
          ▶ Play reference
        </button>
      </div>
    </div>
  );
}
