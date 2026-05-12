import { describe, it, expect } from 'vitest';
import {
  staffPositionToBaseMidi,
  alterationToOffset,
} from '../../src/components/staffAnswer.utils';

// ---------------------------------------------------------------------------
// staffPositionToBaseMidi — hit-test → MIDI mapping
// ---------------------------------------------------------------------------

describe('staffPositionToBaseMidi', () => {
  it('pos −4 → A3 (MIDI 57)', () => expect(staffPositionToBaseMidi(-4)).toBe(57));
  it('pos −2 → C4 (MIDI 60, ledger line below)', () => expect(staffPositionToBaseMidi(-2)).toBe(60));
  it('pos −1 → D4 (MIDI 62)', () => expect(staffPositionToBaseMidi(-1)).toBe(62));
  it('pos  0 → E4 (MIDI 64, bottom line)', () => expect(staffPositionToBaseMidi(0)).toBe(64));
  it('pos  1 → F4 (MIDI 65, first space)', () => expect(staffPositionToBaseMidi(1)).toBe(65));
  it('pos  2 → G4 (MIDI 67, second line)', () => expect(staffPositionToBaseMidi(2)).toBe(67));
  it('pos  4 → B4 (MIDI 71, middle line)', () => expect(staffPositionToBaseMidi(4)).toBe(71));
  it('pos  5 → C5 (MIDI 72, third space)', () => expect(staffPositionToBaseMidi(5)).toBe(72));
  it('pos  8 → F5 (MIDI 77, top line)', () => expect(staffPositionToBaseMidi(8)).toBe(77));
  it('pos  9 → G5 (MIDI 79, space above top)', () => expect(staffPositionToBaseMidi(9)).toBe(79));

  it('clamps below minimum to A3', () => {
    expect(staffPositionToBaseMidi(-99)).toBe(staffPositionToBaseMidi(-4));
  });
  it('clamps above maximum to C6', () => {
    expect(staffPositionToBaseMidi(99)).toBe(staffPositionToBaseMidi(12));
  });
});

// ---------------------------------------------------------------------------
// alterationToOffset — accidental state machine offsets
// ---------------------------------------------------------------------------

describe('alterationToOffset', () => {
  it('flat   → −1 semitone', () => expect(alterationToOffset('flat')).toBe(-1));
  it('natural →  0 semitones', () => expect(alterationToOffset('natural')).toBe(0));
  it('sharp  → +1 semitone', () => expect(alterationToOffset('sharp')).toBe(1));
});
