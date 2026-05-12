/**
 * tests/routes/sessionPage.test.tsx
 *
 * Integration tests for SessionPage (AC-3 + AC-7) — dictation only.
 *
 * AC-3: The session is endless by contract (unless capped). Simulate 25
 *       consecutive attempts via the explicit "Next attempt" button and assert
 *       no session-termination state is reached.
 *
 * AC-7: Switching the answer interface (Staff ↔ Piano) must NOT clear the
 *       partial answer for the current attempt.
 *
 * Audio modules are fully mocked so no real Tone.js playback occurs.
 * VexFlow is mocked to prevent SVG-DOM issues in jsdom.
 * Persistence is provided by an in-memory SQLite server (configured in test-setup.ts).
 *
 * Note: @testing-library/jest-dom is NOT installed — all assertions use
 * native Vitest matchers (toBeTruthy, toBeNull, toBe, etc.).
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import SessionPage from '../../src/routes/SessionPage';
import { save } from '../../src/db/recipes';
import { useSessionStore } from '../../src/store/sessionStore';
import type { DrillRecipe } from '../../src/types/recipe';

// ---------------------------------------------------------------------------
// Module mocks (hoisted by Vitest)
// ---------------------------------------------------------------------------

vi.mock('../../src/audio/player', () => ({
  playMelody: vi.fn(() => Promise.resolve()),
  playNote: vi.fn(),
}));
vi.mock('../../src/audio/cadence', () => ({
  playCadence: vi.fn(() => Promise.resolve()),
  playTonicTriad: vi.fn(() => Promise.resolve()),
  buildTonicTriadMidi: vi.fn(() => [60, 64, 67] as number[]),
}));
vi.mock('../../src/audio/synth', () => ({
  getInstrument: vi.fn(() => ({ triggerAttackRelease: vi.fn() })),
  initAudio: vi.fn(() => Promise.resolve()),
}));

// VexFlow mock — prevents SVG-DOM errors in jsdom.
vi.mock('vexflow', () => {
  class MockRenderer {
    static Backends = { SVG: 0 };
    constructor(_container: unknown, _backend: unknown) {}
    resize() { return this; }
    getContext() { return {}; }
  }
  class MockStave {
    constructor(_x: unknown, _y: unknown, _w: unknown) {}
    addClef() { return this; }
    addKeySignature() { return this; }
    setContext() { return this; }
    draw() { return this; }
    getYForLine() { return 100; }
    getSpacingBetweenLines() { return 10; }
    getWidth() { return 380; }
  }
  class MockStaveNote {
    addModifier() { return this; }
  }
  class MockVoice {
    addTickables() { return this; }
    draw() { return this; }
  }
  class MockFormatter {
    joinVoices() { return this; }
    format() { return this; }
  }
  class MockAccidental {}
  return {
    Renderer: MockRenderer,
    Stave: MockStave,
    StaveNote: MockStaveNote,
    Voice: MockVoice,
    Formatter: MockFormatter,
    Accidental: MockAccidental,
  };
});

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const RECIPE_ID = 'session-test-recipe';

const TEST_RECIPE: DrillRecipe = {
  id: RECIPE_ID,
  tonic: 'C',
  mode: 'major',
  // length=4 so a single piano key click (1 of 4 notes) doesn't auto-submit.
  length: 4,
  allowedScaleDegrees: [
    { degree: 1, alteration: 'natural' },
    { degree: 2, alteration: 'natural' },
    { degree: 3, alteration: 'natural' },
    { degree: 5, alteration: 'natural' },
  ],
  clef: 'treble',
  createdAt: 1_000,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderSessionPage() {
  return render(
    <MemoryRouter initialEntries={[`/play/${RECIPE_ID}`]}>
      <Routes>
        <Route path="/play/:recipeId" element={<SessionPage />} />
        <Route path="/" element={<div data-testid="home-page">Home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Wait for setup screen to render, then pick a submission cap. */
async function pickCap(count: 'Endless' | '10' | '20' | '30' | '50' = 'Endless') {
  await waitFor(() => screen.getByRole('button', { name: count }));
  fireEvent.click(screen.getByRole('button', { name: count }));
}

/** Click the first available scale-degree button 4 times then submit. */
async function completeOneDictationAttempt() {
  await waitFor(() =>
    screen.getByRole('button', { name: 'Scale degree 1' }),
  );
  const noteBtn = screen.getByRole('button', { name: 'Scale degree 1' });
  fireEvent.click(noteBtn);
  fireEvent.click(noteBtn);
  fireEvent.click(noteBtn);
  fireEvent.click(noteBtn);
  fireEvent.click(
    screen.getByRole('button', { name: 'Submit dictation answer' }),
  );
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

afterEach(cleanup);

beforeEach(async () => {
  useSessionStore.setState({
    recipe: null,
    mode: null,
    answerInterface: 'piano',
    partialAnswer: null,
    isActive: false,
  });
  vi.clearAllMocks();
  await save(TEST_RECIPE);
});

// ---------------------------------------------------------------------------
// AC-3: 25-attempt endurance test
// ---------------------------------------------------------------------------

describe('AC-3 — endless session: 25 consecutive Next-button attempts', () => {
  it('dictation Endless session remains active after 25 attempts', async () => {
    renderSessionPage();
    await pickCap('Endless');

    for (let i = 0; i < 25; i++) {
      await completeOneDictationAttempt();
      await waitFor(() => screen.getByRole('button', { name: 'Next attempt' }));
      fireEvent.click(screen.getByRole('button', { name: 'Next attempt' }));
    }

    // After 25 Next clicks, the session must still present the answering UI.
    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    expect(screen.queryByText(/session complete/i)).toBeNull();
    expect(useSessionStore.getState().isActive).toBe(true);
  }, 30_000);
});

// ---------------------------------------------------------------------------
// AC-7: partial-answer preserved across Staff ↔ Piano toggle
// ---------------------------------------------------------------------------

describe('AC-7 integration — toggle does not clear partial answer', () => {
  it('piano key click adds to partialAnswer; toggling to Staff preserves it', async () => {
    renderSessionPage();
    await pickCap('Endless');

    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    expect(useSessionStore.getState().partialAnswer).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Scale degree 1' }));

    await waitFor(() => {
      const pa = useSessionStore.getState().partialAnswer;
      expect(Array.isArray(pa) && (pa as unknown[]).length === 1).toBe(true);
    });

    const partialBefore = useSessionStore.getState().partialAnswer;

    fireEvent.click(screen.getByRole('button', { name: 'Staff' }));

    expect(useSessionStore.getState().answerInterface).toBe('staff');
    expect(useSessionStore.getState().partialAnswer).toEqual(partialBefore);
    expect((useSessionStore.getState().partialAnswer as unknown[]).length).toBe(1);
  });

  it('multiple Piano → Staff → Piano toggles all preserve the same partial answer', async () => {
    renderSessionPage();
    await pickCap('Endless');

    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Scale degree 1' }));
    await waitFor(() => {
      const pa = useSessionStore.getState().partialAnswer;
      expect(Array.isArray(pa) && (pa as unknown[]).length === 1).toBe(true);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Staff' }));
    expect((useSessionStore.getState().partialAnswer as unknown[]).length).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Buttons' }));
    expect((useSessionStore.getState().partialAnswer as unknown[]).length).toBe(1);

    expect(useSessionStore.getState().isActive).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Play melody again — dictation answering phase
// ---------------------------------------------------------------------------

describe('SessionPage — Play melody again (dictation)', () => {
  it('clicking "Play melody again" re-invokes playMelody during answering', async () => {
    const { playMelody } = await import('../../src/audio/player');

    renderSessionPage();
    await pickCap('Endless');

    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    expect(playMelody).toHaveBeenCalledTimes(1);
    const firstCallArg = (playMelody as unknown as { mock: { calls: unknown[][] } })
      .mock.calls[0]?.[0];

    fireEvent.click(screen.getByRole('button', { name: 'Play melody again' }));

    expect(playMelody).toHaveBeenCalledTimes(2);
    const secondCallArg = (playMelody as unknown as { mock: { calls: unknown[][] } })
      .mock.calls[1]?.[0];
    expect(secondCallArg).toEqual(firstCallArg);
  });
});

// ---------------------------------------------------------------------------
// Capped dictation session — submission-limit picker + summary
// ---------------------------------------------------------------------------

describe('SessionPage — capped dictation (submission limit)', () => {
  it('setup screen shows 10/20/30/50/Endless chips', async () => {
    renderSessionPage();

    await waitFor(() => screen.getByText(/how many attempts\?/i));
    for (const label of ['10', '20', '30', '50', 'Endless']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole('button', { name: '10' }));
    await waitFor(() => screen.getByRole('button', { name: 'Scale degree 1' }));
  });

  it('after the chosen count of submits, summary + Restart replace Next attempt', async () => {
    renderSessionPage();
    await pickCap('10');

    for (let i = 0; i < 9; i++) {
      await completeOneDictationAttempt();
      await waitFor(() => screen.getByRole('button', { name: 'Next attempt' }));
      fireEvent.click(screen.getByRole('button', { name: 'Next attempt' }));
    }

    await completeOneDictationAttempt();
    await waitFor(() => screen.getByText(/session complete/i));

    expect(screen.queryByRole('button', { name: 'Next attempt' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Restart session' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Restart session' }));
    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );
    expect(screen.queryByText(/session complete/i)).toBeNull();
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Exit button
// ---------------------------------------------------------------------------

describe('SessionPage — Exit button', () => {
  it('Exit from setup navigates to home and ends session', async () => {
    renderSessionPage();

    await waitFor(() => screen.getByRole('button', { name: 'Exit session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exit session' }));

    await waitFor(() => screen.getByTestId('home-page'));

    expect(useSessionStore.getState().isActive).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Unknown recipe id
// ---------------------------------------------------------------------------

describe('SessionPage — not-found handling', () => {
  it('shows not-found message for unknown recipe id', async () => {
    render(
      <MemoryRouter initialEntries={['/play/does-not-exist']}>
        <Routes>
          <Route path="/play/:recipeId" element={<SessionPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => screen.getByText(/recipe not found/i));
    expect(screen.getByText(/recipe not found/i)).toBeTruthy();
  });
});
