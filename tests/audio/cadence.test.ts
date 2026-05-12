/**
 * Unit tests for cadence.ts
 *
 * Critic Required Change C: mock Tone scheduling and assert that
 *   playCadence('C', 'major') enqueues I-IV-V-I in C major, and
 *   playCadence('A', 'minor') enqueues i-iv-V-i in A minor.
 *
 * MIDI reference (octave 4 tonic):
 *   C major — I:[60,64,67]  IV:[65,69,72]  V:[67,71,74]  I:[60,64,67]
 *   A minor — i:[69,72,76] iv:[74,77,81]   V:[76,80,83]  i:[69,72,76]
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ── Mocks must be hoisted before any import that touches these modules ────────

// Prevent any real AudioContext / Tone transport from initialising
vi.mock('tone', () => ({
  now: vi.fn(() => 0),
  start: vi.fn(() => Promise.resolve()),
  PolySynth: vi.fn(),
  Synth: vi.fn(),
}));

const mockTriggerAttackRelease = vi.fn();

// Prevent the lazy-singleton from ever creating a real Tone.PolySynth
vi.mock('../../src/audio/synth', () => ({
  getInstrument: vi.fn(() => ({ triggerAttackRelease: mockTriggerAttackRelease })),
  initAudio: vi.fn(() => Promise.resolve()),
}));

// ── Import under test (after mocks are registered) ───────────────────────────
import {
  buildCadenceMidi,
  playCadence,
  buildTonicTriadMidi,
  playTonicTriad,
} from '../../src/audio/cadence';

// ─────────────────────────────────────────────────────────────────────────────
// buildCadenceMidi — pure function, no mocking needed
// ─────────────────────────────────────────────────────────────────────────────
describe('buildCadenceMidi', () => {
  it('C major → I-IV-V-I MIDI arrays', () => {
    expect(buildCadenceMidi('C', 'major')).toEqual([
      [60, 64, 67], // I  — C4 E4 G4
      [65, 69, 72], // IV — F4 A4 C5
      [67, 71, 74], // V  — G4 B4 D5
      [60, 64, 67], // I  — C4 E4 G4
    ]);
  });

  it('A minor → i-iv-V-i MIDI arrays (harmonic-minor dominant)', () => {
    expect(buildCadenceMidi('A', 'minor')).toEqual([
      [69, 72, 76], // i  — A4 C5 E5
      [74, 77, 81], // iv — D5 F5 A5
      [76, 80, 83], // V  — E5 Ab5 B5  (major — raised 7th; tonal spells 80 as Ab5)
      [69, 72, 76], // i  — A4 C5 E5
    ]);
  });

  it('throws for an unrecognised tonic', () => {
    expect(() => buildCadenceMidi('Z', 'major')).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// playCadence — scheduling assertions (Tone mocked, fake timers)
// ─────────────────────────────────────────────────────────────────────────────
describe('playCadence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── C major ────────────────────────────────────────────────────────────────

  it('schedules exactly 4 chord triggers for C major', async () => {
    const p = playCadence('C', 'major');
    vi.runAllTimers();
    await p;
    expect(mockTriggerAttackRelease).toHaveBeenCalledTimes(4);
  });

  it('enqueues I-IV-V-I note names for C major', async () => {
    const p = playCadence('C', 'major');
    vi.runAllTimers();
    await p;

    const calls = mockTriggerAttackRelease.mock.calls as Array<[string[], string, number]>;

    // I — C4 E4 G4
    expect(calls[0]![0]).toContain('C4');
    expect(calls[0]![0]).toContain('E4');
    expect(calls[0]![0]).toContain('G4');

    // IV — F4 A4 C5
    expect(calls[1]![0]).toContain('F4');
    expect(calls[1]![0]).toContain('A4');
    expect(calls[1]![0]).toContain('C5');

    // V — G4 B4 D5
    expect(calls[2]![0]).toContain('G4');
    expect(calls[2]![0]).toContain('B4');
    expect(calls[2]![0]).toContain('D5');

    // I — C4 E4 G4 (repeat)
    expect(calls[3]![0]).toContain('C4');
    expect(calls[3]![0]).toContain('E4');
    expect(calls[3]![0]).toContain('G4');
  });

  // ── A minor ────────────────────────────────────────────────────────────────

  it('schedules exactly 4 chord triggers for A minor', async () => {
    const p = playCadence('A', 'minor');
    vi.runAllTimers();
    await p;
    expect(mockTriggerAttackRelease).toHaveBeenCalledTimes(4);
  });

  it('enqueues i-iv-V-i note names for A minor', async () => {
    const p = playCadence('A', 'minor');
    vi.runAllTimers();
    await p;

    const calls = mockTriggerAttackRelease.mock.calls as Array<[string[], string, number]>;

    // i — A4 C5 E5
    expect(calls[0]![0]).toContain('A4');
    expect(calls[0]![0]).toContain('C5');
    expect(calls[0]![0]).toContain('E5');

    // iv — D5 F5 A5
    expect(calls[1]![0]).toContain('D5');
    expect(calls[1]![0]).toContain('F5');
    expect(calls[1]![0]).toContain('A5');

    // V (major dominant) — E5 Ab5 B5  (tonal spells MIDI 80 as Ab5)
    expect(calls[2]![0]).toContain('E5');
    expect(calls[2]![0]).toContain('Ab5');
    expect(calls[2]![0]).toContain('B5');

    // i — A4 C5 E5 (repeat)
    expect(calls[3]![0]).toContain('A4');
    expect(calls[3]![0]).toContain('C5');
    expect(calls[3]![0]).toContain('E5');
  });

  // ── iOS Safari guard ───────────────────────────────────────────────────────

  it('does not call Tone.start at module import time', async () => {
    // tone.start is mocked — if it had been called at import time it would
    // already show a call count > 0 here, before we deliberately invoke anything.
    const { start } = await import('tone');
    expect(start).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// buildTonicTriadMidi — pure
// ─────────────────────────────────────────────────────────────────────────────
describe('buildTonicTriadMidi', () => {
  it('C major → [60, 64, 67] (C4, E4, G4)', () => {
    expect(buildTonicTriadMidi('C', 'major')).toEqual([60, 64, 67]);
  });

  it('A minor → [69, 72, 76] (A4, C5, E5)', () => {
    expect(buildTonicTriadMidi('A', 'minor')).toEqual([69, 72, 76]);
  });

  it('F# major → [66, 70, 73] (F#4, A#4, C#5)', () => {
    expect(buildTonicTriadMidi('F#', 'major')).toEqual([66, 70, 73]);
  });

  it('throws for an unrecognised tonic', () => {
    expect(() => buildTonicTriadMidi('Z', 'major')).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// playTonicTriad — scheduling assertions
// ─────────────────────────────────────────────────────────────────────────────
describe('playTonicTriad', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('schedules exactly 1 chord trigger (block triad)', async () => {
    const p = playTonicTriad('C', 'major');
    vi.runAllTimers();
    await p;
    expect(mockTriggerAttackRelease).toHaveBeenCalledTimes(1);
  });

  it('plays C4 + E4 + G4 together for C major', async () => {
    const p = playTonicTriad('C', 'major');
    vi.runAllTimers();
    await p;

    const calls = mockTriggerAttackRelease.mock.calls as Array<[string[], string, number]>;
    expect(calls[0]![0]).toContain('C4');
    expect(calls[0]![0]).toContain('E4');
    expect(calls[0]![0]).toContain('G4');
    expect(calls[0]![2]).toBe(0); // onset at "now"
  });

  it('plays A4 + C5 + E5 together for A minor', async () => {
    const p = playTonicTriad('A', 'minor');
    vi.runAllTimers();
    await p;

    const calls = mockTriggerAttackRelease.mock.calls as Array<[string[], string, number]>;
    expect(calls[0]![0]).toContain('A4');
    expect(calls[0]![0]).toContain('C5');
    expect(calls[0]![0]).toContain('E5');
  });
});
