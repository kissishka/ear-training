/**
 * Session Zustand store — Phase 7 (Tasks #7, #11).
 *
 * Tracks the active practice session: which recipe, which mode, which
 * answer interface, and — critically — the partial answer accumulated so
 * far for the current attempt.
 *
 * AC-7 PARTIAL ANSWER PRESERVATION
 * ──────────────────────────────────
 * `setAnswerInterface()` switches between 'staff' and 'piano' WITHOUT
 * clearing `partialAnswer`.  This is the core AC-7 invariant: toggling the
 * UI while mid-attempt must not lose the notes already entered.
 *
 * `clearPartialAnswer()` is the explicit reset; callers must invoke it after
 * submitting an attempt (SessionPage orchestrator, Task #11).
 */
import { create } from 'zustand';
import type { PlayerMode, AnswerInterface } from '../types/attempt';
import type { DrillRecipe } from '../types/recipe';

export interface SessionState {
  /** Currently active recipe, or null outside a session. */
  recipe: DrillRecipe | null;
  /** Active player mode. */
  mode: PlayerMode | null;
  /** Which answer interface is visible — 'staff' or 'piano'. */
  answerInterface: AnswerInterface;
  /**
   * Partial answer for the current attempt.
   * Type is unknown and narrowed per mode at scoring time.
   * MUST survive setAnswerInterface() calls (AC-7).
   */
  partialAnswer: unknown;
  /** True while a session is running. */
  isActive: boolean;

  /** Start a new session; resets partialAnswer. */
  startSession: (recipe: DrillRecipe, mode: PlayerMode) => void;
  /**
   * Switch the visible answer interface.
   * partialAnswer is intentionally NOT cleared — AC-7 requirement.
   */
  setAnswerInterface: (iface: AnswerInterface) => void;
  /** Replace the partial answer for the current attempt. */
  setPartialAnswer: (answer: unknown) => void;
  /** Explicit reset after an attempt is submitted. */
  clearPartialAnswer: () => void;
  /** End the session and reset all fields. */
  endSession: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  recipe: null,
  mode: null,
  answerInterface: 'piano',
  partialAnswer: null,
  isActive: false,

  startSession: (recipe, mode) =>
    set({ recipe, mode, partialAnswer: null, isActive: true }),

  // NOTE: partialAnswer is NOT touched here — this is the AC-7 guarantee.
  setAnswerInterface: (iface) => set({ answerInterface: iface }),

  setPartialAnswer: (answer) => set({ partialAnswer: answer }),

  clearPartialAnswer: () => set({ partialAnswer: null }),

  endSession: () =>
    set({
      recipe: null,
      mode: null,
      partialAnswer: null,
      isActive: false,
    }),
}));
