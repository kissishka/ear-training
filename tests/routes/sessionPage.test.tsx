/**
 * tests/routes/sessionPage.test.tsx
 *
 * Integration tests for SessionPage (AC-3 + AC-7).
 *
 * AC-3: The session is endless by contract. Simulate 25 consecutive attempts
 *       via the explicit "Next attempt" button and assert no session-termination
 *       state is reached.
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
 * RTL's getBy* / findBy* already throw when the element is absent, so
 * wrapping them in expect(...).toBeInTheDocument() is unnecessary.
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

/** Poll until the sight-singing verdict buttons are visible (= answering phase). */
async function waitForSightSingingAnswering() {
  // getByRole throws if absent — waitFor retries until it succeeds or times out.
  await waitFor(() => screen.getByRole('button', { name: 'correct' }));
}

/** Poll until the "Next attempt" button is visible (= result phase). */
async function waitForResultPhase() {
  await waitFor(() => screen.getByRole('button', { name: 'Next attempt' }));
}

/**
 * Pick "Dictation" then choose a submission cap on the count-select screen.
 * Defaults to 'Endless' so existing test flows behave like the pre-cap version.
 */
async function pickDictation(count: 'Endless' | '10' | '20' | '30' | '50' = 'Endless') {
  await waitFor(() => screen.getByRole('button', { name: 'Dictation' }));
  fireEvent.click(screen.getByRole('button', { name: 'Dictation' }));
  await waitFor(() => screen.getByRole('button', { name: count }));
  fireEvent.click(screen.getByRole('button', { name: count }));
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

/** Explicit RTL cleanup guarantees no stale DOM between tests. */
afterEach(cleanup);

beforeEach(async () => {
  // Reset Zustand session store to pristine state.
  useSessionStore.setState({
    recipe: null,
    mode: null,
    answerInterface: 'piano',
    partialAnswer: null,
    isActive: false,
  });
  vi.clearAllMocks();

  // Fresh DB is provided by src/test-setup.ts global beforeEach; seed the recipe.
  await save(TEST_RECIPE);
});

// ---------------------------------------------------------------------------
// AC-3: 25-attempt endurance test
// ---------------------------------------------------------------------------

describe('AC-3 — endless session: 25 consecutive Next-button attempts', () => {
  it('sight-singing session remains active after 25 attempts', async () => {
    renderSessionPage();

    // Wait for the mode-selector then pick Sight-singing.
    await waitFor(() => screen.getByRole('button', { name: 'Sight-singing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sight-singing' }));

    // Setup screen — accept defaults and Start.
    await waitFor(() => screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    // Run 25 full attempt cycles.
    for (let i = 0; i < 25; i++) {
      await waitForSightSingingAnswering();
      fireEvent.click(screen.getByRole('button', { name: 'correct' }));
      await waitForResultPhase();
      fireEvent.click(screen.getByRole('button', { name: 'Next attempt' }));
    }

    // After 25 Next clicks, the session must still present the answering UI.
    await waitForSightSingingAnswering();

    // No session-termination text anywhere on the page.
    expect(screen.queryByText(/session ended/i)).toBeNull();
    expect(screen.queryByText(/no more attempts/i)).toBeNull();

    // Zustand store still active.
    expect(useSessionStore.getState().isActive).toBe(true);
  }, 20_000 /* generous timeout for 25 async cycles */);
});

// ---------------------------------------------------------------------------
// AC-7: partial-answer preserved across Staff ↔ Piano toggle
// ---------------------------------------------------------------------------

describe('AC-7 integration — toggle does not clear partial answer', () => {
  it('piano key click adds to partialAnswer; toggling to Staff preserves it', async () => {
    renderSessionPage();

    // Select Dictation → Endless (count-select screen sits between).
    await pickDictation('Endless');

    // Wait for piano interface to appear (answering phase, interface = 'piano').
    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    expect(useSessionStore.getState().partialAnswer).toBeNull();

    // Click piano key C (offset 0 → degree 1 natural → pitch 60).
    fireEvent.click(screen.getByRole('button', { name: 'Scale degree 1' }));

    // Partial answer must now hold exactly 1 note.
    await waitFor(() => {
      const pa = useSessionStore.getState().partialAnswer;
      expect(Array.isArray(pa) && (pa as unknown[]).length === 1).toBe(true);
    });

    const partialBefore = useSessionStore.getState().partialAnswer;

    // Toggle to Staff — partial answer must NOT be cleared.
    fireEvent.click(screen.getByRole('button', { name: 'Staff' }));

    expect(useSessionStore.getState().answerInterface).toBe('staff');
    expect(useSessionStore.getState().partialAnswer).toEqual(partialBefore);
    expect((useSessionStore.getState().partialAnswer as unknown[]).length).toBe(1);
  });

  it('multiple Piano → Staff → Piano toggles all preserve the same partial answer', async () => {
    renderSessionPage();

    await pickDictation('Endless');

    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    // Enter first note.
    fireEvent.click(screen.getByRole('button', { name: 'Scale degree 1' }));
    await waitFor(() => {
      const pa = useSessionStore.getState().partialAnswer;
      expect(Array.isArray(pa) && (pa as unknown[]).length === 1).toBe(true);
    });

    // Piano → Staff → Piano; each toggle must keep the 1 accumulated note.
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

    await pickDictation('Endless');

    // Wait for answering phase (piano interface visible).
    await waitFor(() =>
      screen.getByRole('button', { name: 'Scale degree 1' }),
    );

    // run() already called playMelody once when the attempt started.
    expect(playMelody).toHaveBeenCalledTimes(1);
    const firstCallArg = (playMelody as unknown as { mock: { calls: unknown[][] } })
      .mock.calls[0]?.[0];

    fireEvent.click(screen.getByRole('button', { name: 'Play melody again' }));

    expect(playMelody).toHaveBeenCalledTimes(2);
    const secondCallArg = (playMelody as unknown as { mock: { calls: unknown[][] } })
      .mock.calls[1]?.[0];
    // Same melody replayed.
    expect(secondCallArg).toEqual(firstCallArg);
  });
});

// ---------------------------------------------------------------------------
// Capped dictation session — submission-limit picker + summary
// ---------------------------------------------------------------------------

describe('SessionPage — capped dictation (submission limit)', () => {
  it('Dictation tile opens the count picker with 10/20/30/50/Endless chips', async () => {
    renderSessionPage();

    await waitFor(() => screen.getByRole('button', { name: 'Dictation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dictation' }));

    // Count-select screen.
    await waitFor(() => screen.getByText(/how many attempts\?/i));
    for (const label of ['10', '20', '30', '50', 'Endless']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }

    // Picking a count starts an attempt — piano interface should appear.
    fireEvent.click(screen.getByRole('button', { name: '10' }));
    await waitFor(() => screen.getByRole('button', { name: 'Scale degree 1' }));
  });

  it('after the chosen count of submits, summary + Restart replace Next attempt', async () => {
    renderSessionPage();
    await pickDictation('10');

    // Recipe length is 4 → need 4 note clicks before Submit is enabled.
    async function completeOneAttempt() {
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

    for (let i = 0; i < 9; i++) {
      await completeOneAttempt();
      await waitFor(() => screen.getByRole('button', { name: 'Next attempt' }));
      fireEvent.click(screen.getByRole('button', { name: 'Next attempt' }));
    }

    // 10th submit: the result phase should now show the session summary.
    await completeOneAttempt();
    await waitFor(() => screen.getByText(/session complete/i));

    expect(screen.queryByRole('button', { name: 'Next attempt' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Restart session' })).toBeTruthy();

    // Restart kicks off a fresh capped session (counter resets, summary gone).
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
  it('Exit from mode-select navigates to home and ends session', async () => {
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

    // "Recipe not found." text should appear once the DB lookup resolves.
    await waitFor(() => screen.getByText(/recipe not found/i));
    expect(screen.getByText(/recipe not found/i)).toBeTruthy();
  });
});
