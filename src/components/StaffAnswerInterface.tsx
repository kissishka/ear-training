/**
 * StaffAnswerInterface
 * =====================
 * VexFlow 4 treble-clef staff for note-answer input.
 *
 * ACCIDENTAL STATE MACHINE
 * ─────────────────────────
 *   State: pendingAlteration ∈ { 'flat' | 'natural' | 'sharp' }
 *   Initial state: 'natural'
 *
 *   Transitions:
 *     tap ♭ button  → pendingAlteration = 'flat'    (button visually active)
 *     tap ♮ button  → pendingAlteration = 'natural' (button visually active)
 *     tap ♯ button  → pendingAlteration = 'sharp'   (button visually active)
 *
 *     tap staff position →
 *       1. Convert y-coordinate to integer staff position
 *          (0 = bottom line E4, 8 = top line F5; negative = below staff)
 *       2. Look up base MIDI from TREBLE_BASE (natural/white-key pitch)
 *       3. Apply alteration: flat → −1 semitone, natural → 0, sharp → +1
 *       4. Derive ScaleDegree via scaleDegreeOf(finalMidi, tonic, mode)
 *       5. Emit onAnswer(scaleDegree)
 *       6. Reset pendingAlteration → 'natural'
 *
 * CAST ISOLATION (noUncheckedIndexedAccess)
 * ─────────────────────────────────────────
 *   The sole `as number` cast on a VexFlow-related value (TREBLE_BASE array)
 *   is contained in staffPositionToBaseMidi(). All other code calls that
 *   helper — no raw array index or `as` cast appears elsewhere in this file.
 */

import { useState, useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import { Renderer, Stave } from 'vexflow';
import { scaleDegreeOf, pitchFor } from '../music/tonality';
import type { ModeName, ScaleDegree, Alteration } from '../types/recipe';
import { staffPositionToBaseMidi, alterationToOffset } from './staffAnswer.utils';

function vexKeySignature(tonic: string, mode: ModeName): string {
  return mode === 'minor' ? `${tonic}m` : tonic;
}

interface StaveGeometry {
  bottomLineY: number;
  halfSpacing: number;
}

export interface StaffAnswerInterfaceProps {
  tonic: string;
  mode: ModeName;
  onAnswer: (degree: ScaleDegree, midiOffsetFromTonic: number) => void;
}

export default function StaffAnswerInterface({
  tonic,
  mode,
  onAnswer,
}: StaffAnswerInterfaceProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const geometryRef = useRef<StaveGeometry | null>(null);
  const [pendingAlteration, setPendingAlteration] = useState<Alteration>('natural');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const width = Math.max(container.clientWidth || 0, 300);
    const renderer = new Renderer(container, Renderer.Backends.SVG);
    renderer.resize(width, 150);
    const context = renderer.getContext();

    const stave = new Stave(10, 40, width - 20);
    stave.addClef('treble');
    try {
      stave.addKeySignature(vexKeySignature(tonic, mode));
    } catch {
      // Unrecognised key signature — render without key signature
    }
    stave.setContext(context).draw();

    geometryRef.current = {
      bottomLineY: stave.getYForLine(4),
      halfSpacing: stave.getSpacingBetweenLines() / 2,
    };

    return () => {
      container.innerHTML = '';
    };
  }, [tonic, mode]);

  function handleStaffClick(event: MouseEvent<HTMLDivElement>) {
    const geo = geometryRef.current;
    const container = containerRef.current;
    if (!geo || !container) return;

    const rect = container.getBoundingClientRect();
    const relY = event.clientY - rect.top;

    const position = Math.round((geo.bottomLineY - relY) / geo.halfSpacing);

    const baseMidi = staffPositionToBaseMidi(position);
    const finalMidi = baseMidi + alterationToOffset(pendingAlteration);
    const degree = scaleDegreeOf(finalMidi, tonic, mode);
    const tonicMidi = pitchFor(tonic, { degree: 1, alteration: 'natural' }, 0);

    onAnswer(degree, finalMidi - tonicMidi);
    setPendingAlteration('natural');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        role="group"
        aria-label="Accidental for next note"
        style={{ display: 'flex', gap: 6 }}
      >
        {(['flat', 'natural', 'sharp'] as const).map((alt) => {
          const symbol = alt === 'flat' ? '♭' : alt === 'natural' ? '♮' : '♯';
          const active = pendingAlteration === alt;
          return (
            <button
              key={alt}
              type="button"
              className="btn-toggle"
              aria-pressed={active}
              aria-label={alt}
              onClick={() => setPendingAlteration(alt)}
              style={{ fontSize: 18, minWidth: 44, padding: '4px 12px' }}
            >
              {symbol}
            </button>
          );
        })}
      </div>

      <div
        ref={containerRef}
        role="button"
        tabIndex={0}
        aria-label="Staff — click a line or space to answer"
        onClick={handleStaffClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
          }
        }}
        className="surface"
        style={{ cursor: 'crosshair', width: '100%', minHeight: 150, padding: '4px' }}
      />
    </div>
  );
}
