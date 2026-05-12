/**
 * tests/store/sessionStore.test.ts
 *
 * Unit tests for the sessionStore Zustand slice.
 *
 * Primary focus: AC-7 partial-answer preservation across answer-interface
 * toggle (staff ↔ piano). The invariant: setAnswerInterface() must NOT clear
 * partialAnswer.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useSessionStore } from '../../src/store/sessionStore';
import type { DrillRecipe } from '../../src/types/recipe';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRecipe(): DrillRecipe {
  return {
    id: 'test-recipe',
    tonic: 'C',
    mode: 'major',
    length: 4,
    allowedScaleDegrees: [{ degree: 1, alteration: 'natural' }],
    clef: 'treble',
    createdAt: 0,
  };
}

beforeEach(() => {
  // Reset store to initial state before each test.
  useSessionStore.setState({
    recipe: null,
    mode: null,
    answerInterface: 'piano',
    partialAnswer: null,
    isActive: false,
  });
});

// ---------------------------------------------------------------------------
// AC-7: partial answer survives interface toggle
// ---------------------------------------------------------------------------

describe('sessionStore — AC-7 partial answer preserved across toggle', () => {
  it('setAnswerInterface piano→staff does NOT clear partialAnswer', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setPartialAnswer([{ pitch: 60 }]);

    useSessionStore.getState().setAnswerInterface('staff');

    expect(useSessionStore.getState().partialAnswer).toEqual([{ pitch: 60 }]);
    expect(useSessionStore.getState().answerInterface).toBe('staff');
  });

  it('setAnswerInterface staff→piano does NOT clear partialAnswer', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setAnswerInterface('staff');
    useSessionStore.getState().setPartialAnswer([{ pitch: 60 }, { pitch: 62 }]);

    useSessionStore.getState().setAnswerInterface('piano');

    expect(useSessionStore.getState().partialAnswer).toEqual([
      { pitch: 60 },
      { pitch: 62 },
    ]);
    expect(useSessionStore.getState().answerInterface).toBe('piano');
  });

  it('multiple toggles preserve the same partialAnswer', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setPartialAnswer('partial-data');

    useSessionStore.getState().setAnswerInterface('staff');
    useSessionStore.getState().setAnswerInterface('piano');
    useSessionStore.getState().setAnswerInterface('staff');

    expect(useSessionStore.getState().partialAnswer).toBe('partial-data');
  });
});

// ---------------------------------------------------------------------------
// clearPartialAnswer
// ---------------------------------------------------------------------------

describe('sessionStore — clearPartialAnswer', () => {
  it('resets partialAnswer to null', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setPartialAnswer([{ pitch: 64 }]);

    useSessionStore.getState().clearPartialAnswer();

    expect(useSessionStore.getState().partialAnswer).toBeNull();
  });

  it('does not affect answerInterface or isActive', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setAnswerInterface('staff');
    useSessionStore.getState().setPartialAnswer('x');

    useSessionStore.getState().clearPartialAnswer();

    expect(useSessionStore.getState().answerInterface).toBe('staff');
    expect(useSessionStore.getState().isActive).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// startSession
// ---------------------------------------------------------------------------

describe('sessionStore — startSession', () => {
  it('sets recipe, mode, isActive=true, and clears partialAnswer', () => {
    useSessionStore.getState().setPartialAnswer('leftover');
    const recipe = makeRecipe();

    useSessionStore.getState().startSession(recipe, 'dictation');

    const s = useSessionStore.getState();
    expect(s.recipe).toEqual(recipe);
    expect(s.mode).toBe('dictation');
    expect(s.isActive).toBe(true);
    expect(s.partialAnswer).toBeNull();
  });

  it('starting a second session resets partialAnswer from the previous', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setPartialAnswer([{ pitch: 64 }]);

    useSessionStore.getState().startSession(makeRecipe(), 'sightSinging');

    expect(useSessionStore.getState().partialAnswer).toBeNull();
    expect(useSessionStore.getState().mode).toBe('sightSinging');
  });
});

// ---------------------------------------------------------------------------
// endSession
// ---------------------------------------------------------------------------

describe('sessionStore — endSession', () => {
  it('resets all fields', () => {
    useSessionStore.getState().startSession(makeRecipe(), 'dictation');
    useSessionStore.getState().setPartialAnswer([{ pitch: 60 }]);
    useSessionStore.getState().setAnswerInterface('staff');

    useSessionStore.getState().endSession();

    const s = useSessionStore.getState();
    expect(s.recipe).toBeNull();
    expect(s.mode).toBeNull();
    expect(s.partialAnswer).toBeNull();
    expect(s.isActive).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// setAnswerInterface
// ---------------------------------------------------------------------------

describe('sessionStore — setAnswerInterface', () => {
  it('defaults to piano', () => {
    expect(useSessionStore.getState().answerInterface).toBe('piano');
  });

  it('switches to staff', () => {
    useSessionStore.getState().setAnswerInterface('staff');
    expect(useSessionStore.getState().answerInterface).toBe('staff');
  });

  it('switches back to piano', () => {
    useSessionStore.getState().setAnswerInterface('staff');
    useSessionStore.getState().setAnswerInterface('piano');
    expect(useSessionStore.getState().answerInterface).toBe('piano');
  });
});
