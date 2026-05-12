/**
 * SessionPage orchestrator — Phase 7e (Task #11, S7.6).
 *
 * Contract (AC-3):
 *   The session is ENDLESS — no internal attempt counter terminates it.
 *   Completing an attempt shows a score and an explicit "Next attempt" button.
 *   There is NO auto-advance. The user must press the button to continue.
 *   Only the "Exit" button ends the session.
 *
 * AC-7 partial-answer preservation:
 *   The Staff/Piano toggle does NOT clear the in-progress answer.
 *   Partial answer lives in sessionStore.partialAnswer and survives the toggle.
 *
 * Attempt logging (AC-5):
 *   On attempt completion → db/attempts.append(attempt)
 *                         → db/streak.tickForToday(Date.now())
 *   Both are fire-and-forget (DB writes do not block the UI transition).
 */

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { Note as TonalNote } from 'tonal';

// DB
import { get as getRecipe } from '../db/recipes';
import { append } from '../db/attempts';
import { tickForToday } from '../db/streak';

// Audio
import { playMelody } from '../audio/player';
import { initAudio } from '../audio/synth';

// Music
import { pitchFor } from '../music/tonality';
import { solfegeFor } from '../music/solfege';
import { degreeLabel } from '../music/degreeLabel';

// Mode modules
import { dictationModule } from '../modes/dictation';
import { sightSingingMode } from '../modes/sightSinging';
import type { SightSingingVerdict } from '../modes/sightSinging';
import {
  run as intervalRun,
  intervalRecognitionMode,
} from '../modes/intervalRecognition';
import type { IntervalAnswer, Direction } from '../modes/intervalRecognition';
import { scaleDegreeMode } from '../modes/scaleDegree';

// Store
import { useSessionStore } from '../store/sessionStore';

// Components
import ModeSelector from '../components/ModeSelector';
import StaffAnswerInterface from '../components/StaffAnswerInterface';
import DegreeButtonAnswerInterface from '../components/DegreeButtonAnswerInterface';
import SightSingingView from '../components/SightSingingView';
import NotFoundPage from './NotFoundPage';

// Types
import type {
  DrillRecipe,
  ScaleDegree,
  ModeName,
} from '../types/recipe';
import type { PlayerMode, AnswerInterface, Attempt } from '../types/attempt';
import type { Note } from '../types/note';
import type { GeneratedMelody } from '../types/melody';
import {
  DEFAULT_LOW_NOTE,
  DEFAULT_HIGH_NOTE,
} from '../music/melodyGenerator';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** All interval names produced by tonal's Interval.distance. */
const INTERVAL_NAMES = [
  '1P', '2m', '2M', '3m', '3M', '4P', '5d',
  '5P', '6m', '6M', '7m', '7M', '8P',
] as const;

const DIRECTIONS: Direction[] = ['ascending', 'descending', 'unison'];

const MODE_LABEL: Record<PlayerMode, string> = {
  dictation: 'Dictation',
  sightSinging: 'Sight-singing',
  intervalRecognition: 'Interval Recognition',
  scaleDegree: 'Scale Degree',
};

/** Submission-cap choices offered when entering Dictation mode. */
const SUBMISSION_LIMIT_OPTIONS: ReadonlyArray<number | 'endless'> = [
  10, 20, 30, 50, 'endless',
];

/** Pitch-picker pool used by the setup screen — kept in sync with BuilderPage. */
const NOTE_OPTIONS: ReadonlyArray<string> = (() => {
  const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const names: string[] = [];
  for (let octave = 3; octave <= 5; octave++) {
    for (const pc of PITCH_CLASSES) names.push(`${pc}${octave}`);
  }
  names.push('C6');
  return names;
})();

function midiOf(name: string): number {
  return TonalNote.midi(name) ?? -1;
}

// ---------------------------------------------------------------------------
// Phase type
// ---------------------------------------------------------------------------

type Phase = 'mode-select' | 'setup' | 'running' | 'answering' | 'result';

// ---------------------------------------------------------------------------
// Sub-components (defined in this file — single-use in SessionPage only)
// ---------------------------------------------------------------------------

function midiName(midi: number): string {
  const name = TonalNote.fromMidi(midi);
  return typeof name === 'string' && name.length > 0 ? name : `midi:${midi}`;
}

/**
 * Debug panel — shows the expected dictation melody alongside the user's
 * input, side by side, with per-note match indicators. Collapsible.
 */
function DictationDebugPanel({
  expected,
  input,
}: {
  expected: GeneratedMelody;
  input: Note[];
}) {
  const rows = Math.max(expected.length, input.length);
  return (
    <details className="debug-panel">
      <summary>🐛 Debug: expected vs input</summary>
      <div style={{ marginTop: 8, overflowX: 'auto' }}>
        <table className="debug-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Expected (played)</th>
              <th>Your input</th>
              <th style={{ textAlign: 'center' }}>Match</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, i) => {
              const exp = expected[i];
              const ans = input[i];
              const match =
                exp !== undefined && ans !== undefined && exp.pitch === ans.pitch;
              const cls =
                exp !== undefined && ans !== undefined
                  ? (match ? 'debug-row-match' : 'debug-row-mismatch')
                  : '';
              return (
                <tr key={i} className={cls}>
                  <td>{i + 1}</td>
                  <td>
                    {exp ? (
                      <>
                        {midiName(exp.pitch)}{' '}
                        <span className="faint">
                          (midi {exp.pitch} · {degreeLabel(exp.scaleDegree)} ·{' '}
                          {exp.solfege})
                        </span>
                      </>
                    ) : (
                      <span className="faint">—</span>
                    )}
                  </td>
                  <td>
                    {ans ? (
                      <>
                        {midiName(ans.pitch)}{' '}
                        <span className="faint">
                          (midi {ans.pitch} · {degreeLabel(ans.scaleDegree)} ·{' '}
                          {ans.solfege})
                        </span>
                      </>
                    ) : (
                      <span className="faint">—</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    {exp === undefined || ans === undefined
                      ? ''
                      : match
                        ? '✓'
                        : '✗'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Dictation answer panel — staff or piano based on answerInterface. */
function DictationAnswerPanel({
  recipe,
  expected,
  partialNotes,
  answerInterface,
  onNote,
  onDeleteAt,
  onSubmit,
  onPlayMelody,
}: {
  recipe: DrillRecipe;
  expected: GeneratedMelody;
  partialNotes: Note[];
  answerInterface: AnswerInterface;
  onNote: (degree: ScaleDegree, midiOffsetFromTonic: number) => void;
  onDeleteAt: (index: number) => void;
  onSubmit: () => void;
  onPlayMelody: () => void;
}) {
  const canSubmit = partialNotes.length === expected.length;
  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onPlayMelody}
          aria-label="Play melody again"
        >
          ▶ Play melody again
        </button>
      </div>
      <div
        className="muted"
        style={{ marginBottom: 8, fontSize: '0.9rem' }}
        aria-live="polite"
      >
        Notes entered:{' '}
        <span style={{ color: 'var(--text)', fontWeight: 600 }}>
          {partialNotes.length} / {expected.length}
        </span>
        <span className="faint tiny" style={{ marginLeft: 8 }}>
          (click a note or press Backspace to delete)
        </span>
      </div>
      {partialNotes.length > 0 && (
        <div style={{ marginBottom: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {partialNotes.map((n, i) => (
            <button
              key={i}
              type="button"
              className="chip"
              onClick={() => onDeleteAt(i)}
              aria-label={`Delete note ${i + 1} (${degreeLabel(n.scaleDegree)})`}
              title="Click to delete"
            >
              <span>{degreeLabel(n.scaleDegree)}</span>
              <span className="chip-x">×</span>
            </button>
          ))}
        </div>
      )}
      {answerInterface === 'staff' ? (
        <StaffAnswerInterface tonic={recipe.tonic} mode={recipe.mode} onAnswer={onNote} />
      ) : (
        <DegreeButtonAnswerInterface
          tonic={recipe.tonic}
          mode={recipe.mode}
          allowedDegrees={recipe.allowedScaleDegrees}
          onAnswer={onNote}
        />
      )}
      <div style={{ marginTop: 14 }}>
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!canSubmit}
          onClick={onSubmit}
          aria-label="Submit dictation answer"
        >
          Submit
        </button>
      </div>
      <DictationDebugPanel expected={expected} input={partialNotes} />
    </div>
  );
}

/** Interval recognition panel — name select + direction buttons + submit. */
function IntervalPanel({
  intervalName,
  intervalDir,
  onNameChange,
  onDirChange,
  onSubmit,
}: {
  intervalName: string;
  intervalDir: Direction | '';
  onNameChange: (n: string) => void;
  onDirChange: (d: Direction) => void;
  onSubmit: () => void;
}) {
  const canSubmit = intervalName !== '' && intervalDir !== '';
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <label htmlFor="interval-name-select" className="section-title" style={{ display: 'block' }}>
          Interval name
        </label>
        <select
          id="interval-name-select"
          className="input"
          value={intervalName}
          onChange={(e) => onNameChange(e.target.value)}
          aria-label="Interval name"
        >
          <option value="">— select —</option>
          {INTERVAL_NAMES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div>
        <span className="section-title" style={{ display: 'block' }}>Direction</span>
        <div
          role="group"
          aria-label="Interval direction"
          style={{ display: 'flex', gap: 6 }}
        >
          {DIRECTIONS.map((d) => (
            <button
              key={d}
              type="button"
              className="btn-toggle"
              aria-pressed={intervalDir === d}
              onClick={() => onDirChange(d)}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
      <div>
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!canSubmit}
          onClick={onSubmit}
          aria-label="Submit interval answer"
        >
          Submit
        </button>
      </div>
    </div>
  );
}

/** Scale-degree panel — staff or buttons interface; one tap = immediate submit. */
function ScaleDegreePanel({
  tonic,
  mode,
  allowedDegrees,
  answerInterface,
  onAnswer,
}: {
  tonic: string;
  mode: ModeName;
  allowedDegrees: readonly ScaleDegree[];
  answerInterface: AnswerInterface;
  onAnswer: (degree: ScaleDegree) => void;
}) {
  const handleAnswer = (degree: ScaleDegree) => onAnswer(degree);
  return answerInterface === 'staff' ? (
    <StaffAnswerInterface tonic={tonic} mode={mode} onAnswer={handleAnswer} />
  ) : (
    <DegreeButtonAnswerInterface
      tonic={tonic}
      mode={mode}
      allowedDegrees={allowedDegrees}
      onAnswer={handleAnswer}
    />
  );
}

// ---------------------------------------------------------------------------
// SessionPage
// ---------------------------------------------------------------------------

export default function SessionPage() {
  const { recipeId } = useParams<{ recipeId: string }>();
  const navigate = useNavigate();

  const [recipe, setRecipe] = useState<DrillRecipe | null>(null);
  const [recipeMissing, setRecipeMissing] = useState(false);
  const notFound = !recipeId || recipeMissing;

  useEffect(() => {
    if (!recipeId) return;
    void getRecipe(recipeId).then((r) => {
      if (!r) {
        setRecipeMissing(true);
        return;
      }
      setRecipe(r);
    });
  }, [recipeId]);

  const [phase, setPhase] = useState<Phase>('mode-select');
  const [activeMode, setActiveMode] = useState<PlayerMode | null>(null);

  const [expected, setExpected] = useState<unknown>(null);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [currentMelody, setCurrentMelody] = useState<GeneratedMelody>([]);

  const [intervalName, setIntervalName] = useState<string>('');
  const [intervalDir, setIntervalDir] = useState<Direction | ''>('');

  const [lastScore, setLastScore] = useState<0 | 0.5 | 1 | null>(null);
  const [lastDictationAnswer, setLastDictationAnswer] = useState<Note[]>([]);

  const [submissionLimit, setSubmissionLimit] = useState<number | null>(null);
  const [submissionsCompleted, setSubmissionsCompleted] = useState(0);
  const [tallyCorrect, setTallyCorrect] = useState(0);
  const [tallyIncorrect, setTallyIncorrect] = useState(0);

  const [sessionLowNote, setSessionLowNote] = useState<string>(DEFAULT_LOW_NOTE);
  const [sessionHighNote, setSessionHighNote] = useState<string>(DEFAULT_HIGH_NOTE);
  const [primedForRecipeId, setPrimedForRecipeId] = useState<string | null>(null);
  if (recipe && primedForRecipeId !== recipe.id) {
    setPrimedForRecipeId(recipe.id);
    setSessionLowNote(recipe.lowNote ?? DEFAULT_LOW_NOTE);
    setSessionHighNote(recipe.highNote ?? DEFAULT_HIGH_NOTE);
  }

  function recipeForSession(): DrillRecipe {
    if (!recipe) throw new Error('recipeForSession called before recipe loaded');
    return { ...recipe, lowNote: sessionLowNote, highNote: sessionHighNote };
  }

  const {
    answerInterface,
    partialAnswer,
    setAnswerInterface,
    setPartialAnswer,
    clearPartialAnswer,
    startSession,
    endSession,
  } = useSessionStore();

  function resetPerModeState() {
    setIntervalName('');
    setIntervalDir('');
  }

  async function runAttempt(mode: PlayerMode) {
    if (!recipe) return;
    setPhase('running');
    clearPartialAnswer();
    resetPerModeState();
    setLastDictationAnswer([]);

    const sessionState = { partialAnswer: null };
    const effectiveRecipe = recipeForSession();

    try {
      if (mode === 'dictation') {
        const r = await dictationModule.run(effectiveRecipe, sessionState);
        setExpected(r.expected);
        setStartedAt(r.startedAt);
        setCurrentMelody(r.expected);
      } else if (mode === 'sightSinging') {
        const r = await sightSingingMode.run(effectiveRecipe, sessionState);
        setExpected(r.expected);
        setStartedAt(r.startedAt);
        setCurrentMelody(r.expected);
      } else if (mode === 'intervalRecognition') {
        const r = await intervalRun(effectiveRecipe, sessionState);
        setExpected(r.expected);
        setStartedAt(r.startedAt);
        setCurrentMelody(r.melody);
      } else {
        const r = await scaleDegreeMode.run(effectiveRecipe, sessionState);
        setExpected(r.expected);
        setStartedAt(r.startedAt);
        setCurrentMelody([]);
      }
      setPhase('answering');
    } catch (err) {
      console.error('[SessionPage] run error:', err);
      setPhase('answering');
    }
  }

  function handleSelectMode(mode: PlayerMode) {
    if (!recipe) return;
    setActiveMode(mode);
    setPhase('setup');
  }

  function setupRangeError(): string | null {
    if (!recipe) return null;
    const lowMidi = midiOf(sessionLowNote);
    const highMidi = midiOf(sessionHighNote);
    if (lowMidi < 0 || highMidi < 0) return 'Invalid note name.';
    if (lowMidi >= highMidi) return 'Lowest note must be below highest note.';
    return null;
  }

  async function handleStartFromSetup(limit: number | null = null) {
    if (!recipe || !activeMode) return;
    if (setupRangeError()) return;
    if (activeMode === 'dictation') {
      setSubmissionLimit(limit);
      setSubmissionsCompleted(0);
      setTallyCorrect(0);
      setTallyIncorrect(0);
    }
    await initAudio();
    startSession(recipe, activeMode);
    void runAttempt(activeMode);
  }

  async function submitAnswer(answer: unknown) {
    if (!activeMode || !recipe) return;

    let score: 0 | 0.5 | 1;
    if (activeMode === 'dictation') {
      score = dictationModule.score(
        expected as GeneratedMelody,
        answer as Note[],
      );
      setLastDictationAnswer(answer as Note[]);
    } else if (activeMode === 'sightSinging') {
      score = sightSingingMode.score(
        expected as GeneratedMelody,
        answer as SightSingingVerdict,
      );
    } else if (activeMode === 'intervalRecognition') {
      score = intervalRecognitionMode.score(
        expected as IntervalAnswer,
        answer as IntervalAnswer,
      );
    } else {
      score = scaleDegreeMode.score(
        expected as ScaleDegree,
        answer as ScaleDegree,
      );
    }

    setLastScore(score);
    clearPartialAnswer();

    if (activeMode === 'dictation') {
      setSubmissionsCompleted((prev) => prev + 1);
      if (score === 1) setTallyCorrect((prev) => prev + 1);
      else setTallyIncorrect((prev) => prev + 1);
    }

    const attempt: Attempt = {
      id: uuidv4(),
      recipeId: recipe.id,
      mode: activeMode,
      answerInterface,
      melody: currentMelody,
      answer,
      score,
      startedAt,
      completedAt: Date.now(),
    };

    void append(attempt).then(() => tickForToday(Date.now()));

    setPhase('result');
  }

  function handleDictationNote(degree: ScaleDegree, midiOffsetFromTonic: number) {
    if (activeMode !== 'dictation' || expected === null || !recipe) return;
    const melody = expected as GeneratedMelody;
    const current = Array.isArray(partialAnswer) ? (partialAnswer as Note[]) : [];
    if (current.length >= melody.length) return;

    const tonicMidi = pitchFor(recipe.tonic, { degree: 1, alteration: 'natural' }, 0);
    const note: Note = {
      pitch: tonicMidi + midiOffsetFromTonic,
      scaleDegree: degree,
      solfege: solfegeFor(degree),
    };
    setPartialAnswer([...current, note]);
  }

  function handleDictationDeleteAt(index: number) {
    if (activeMode !== 'dictation') return;
    const current = Array.isArray(partialAnswer) ? (partialAnswer as Note[]) : [];
    if (index < 0 || index >= current.length) return;
    setPartialAnswer(current.filter((_, i) => i !== index));
  }

  function handleDictationSubmit() {
    if (activeMode !== 'dictation' || expected === null) return;
    const melody = expected as GeneratedMelody;
    const current = Array.isArray(partialAnswer) ? (partialAnswer as Note[]) : [];
    if (current.length !== melody.length) return;
    void submitAnswer(current);
  }

  function handleScaleDegreeAnswer(degree: ScaleDegree) {
    void submitAnswer(degree);
  }

  function handleNext() {
    if (activeMode) {
      void runAttempt(activeMode);
    }
  }

  function handleRestart() {
    if (!activeMode) return;
    setSubmissionsCompleted(0);
    setTallyCorrect(0);
    setTallyIncorrect(0);
    setLastScore(null);
    setLastDictationAnswer([]);
    void runAttempt(activeMode);
  }

  function handleExit() {
    endSession();
    navigate('/');
  }

  useEffect(() => {
    if (activeMode !== 'dictation' || phase !== 'answering') return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Backspace') {
        const current = Array.isArray(partialAnswer) ? (partialAnswer as Note[]) : [];
        if (current.length === 0) return;
        e.preventDefault();
        handleDictationDeleteAt(current.length - 1);
      } else if (e.key === 'Enter') {
        const current = Array.isArray(partialAnswer) ? (partialAnswer as Note[]) : [];
        const melody = expected as GeneratedMelody | null;
        if (melody && current.length === melody.length) {
          e.preventDefault();
          handleDictationSubmit();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMode, phase, partialAnswer, expected]); // eslint-disable-line react-hooks/exhaustive-deps

  if (notFound) {
    return <NotFoundPage notFoundType="recipe" />;
  }

  if (!recipe) {
    return <div className="app-shell muted">Loading…</div>;
  }

  // ── Mode selection ─────────────────────────────────────────────────────
  if (phase === 'mode-select') {
    return (
      <div className="app-shell-narrow">
        <div className="page-header">
          <h1 style={{ fontSize: '1.15rem' }}>
            {recipe.name?.trim() || `${recipe.tonic} ${recipe.mode}`}{' '}
            <span className="faint" style={{ fontWeight: 400 }}>· {recipe.length} notes</span>
          </h1>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Exit session"
            onClick={handleExit}
          >
            ✕ Exit
          </button>
        </div>
        <h2 className="section-title">Choose a mode</h2>
        <ModeSelector onSelect={handleSelectMode} />
      </div>
    );
  }

  // ── Setup ──────────────────────────────────────────────────────────────
  if (phase === 'setup') {
    const rangeError = setupRangeError();
    const headerSubtitle =
      activeMode === 'dictation'
        ? 'Dictation'
        : activeMode
          ? MODE_LABEL[activeMode]
          : '';
    return (
      <div className="app-shell-narrow">
        <div className="page-header">
          <h1 style={{ fontSize: '1.15rem' }}>
            {recipe.name?.trim() || `${recipe.tonic} ${recipe.mode}`}{' '}
            <span className="faint" style={{ fontWeight: 400 }}>· {headerSubtitle}</span>
          </h1>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Exit session"
            onClick={handleExit}
          >
            ✕ Exit
          </button>
        </div>

        <section className="card" style={{ marginBottom: '1.25rem' }}>
          <h2 className="section-title">Pitch range</h2>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field">
              Lowest note
              <select
                className="input"
                aria-label="Lowest note"
                value={sessionLowNote}
                onChange={(e) => setSessionLowNote(e.target.value)}
              >
                {NOTE_OPTIONS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Highest note
              <select
                className="input"
                aria-label="Highest note"
                value={sessionHighNote}
                onChange={(e) => setSessionHighNote(e.target.value)}
              >
                {NOTE_OPTIONS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          {rangeError && (
            <div role="alert" className="alert-error" style={{ marginTop: 10 }}>
              {rangeError}
            </div>
          )}
        </section>

        {activeMode === 'dictation' ? (
          <section>
            <h2 className="section-title">How many attempts?</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {SUBMISSION_LIMIT_OPTIONS.map((opt) => {
                const label = opt === 'endless' ? 'Endless' : String(opt);
                const value = opt === 'endless' ? null : opt;
                return (
                  <button
                    key={label}
                    type="button"
                    className="option-card"
                    aria-label={label}
                    disabled={rangeError !== null}
                    onClick={() => handleStartFromSetup(value)}
                  >
                    <span style={{ fontWeight: 600, fontSize: '1rem' }}>{label}</span>
                    {opt !== 'endless' && (
                      <span className="muted tiny" style={{ marginLeft: 8 }}>
                        attempts then session ends
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-lg"
            aria-label="Start"
            disabled={rangeError !== null}
            onClick={() => handleStartFromSetup(null)}
          >
            Start →
          </button>
        )}
      </div>
    );
  }

  // ── Running ────────────────────────────────────────────────────────────
  if (phase === 'running') {
    return (
      <div className="app-shell" style={{ textAlign: 'center', paddingTop: '4rem' }}>
        <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }} aria-hidden="true">🎵</div>
        <p aria-live="polite" className="muted">Playing…</p>
      </div>
    );
  }

  // ── Answering + Result ─────────────────────────────────────────────────
  const showInterfaceToggle =
    phase === 'answering' &&
    (activeMode === 'dictation' || activeMode === 'scaleDegree');

  return (
    <div className="app-shell">
      <div className="page-header">
        <span className="muted" style={{ fontWeight: 500, fontSize: '0.9rem' }}>
          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
            {activeMode ? MODE_LABEL[activeMode] : ''}
          </span>{' '}
          · {recipe.name?.trim() || `${recipe.tonic} ${recipe.mode}`}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Exit session"
          onClick={handleExit}
        >
          ✕ Exit
        </button>
      </div>

      {showInterfaceToggle && (
        <div
          role="group"
          aria-label="Answer interface"
          style={{ display: 'flex', gap: 6, marginBottom: '1rem' }}
        >
          {(['staff', 'piano'] as const).map((iface) => {
            const ifaceLabel = iface === 'staff' ? 'Staff' : 'Buttons';
            return (
              <button
                key={iface}
                type="button"
                className="btn-toggle"
                aria-pressed={answerInterface === iface}
                aria-label={ifaceLabel}
                onClick={() => setAnswerInterface(iface)}
              >
                {ifaceLabel}
              </button>
            );
          })}
        </div>
      )}

      {phase === 'answering' && (
        <div style={{ marginBottom: '1rem' }}>
          {activeMode === 'dictation' && recipe && (
            <DictationAnswerPanel
              recipe={recipe}
              expected={expected as GeneratedMelody}
              partialNotes={
                Array.isArray(partialAnswer) ? (partialAnswer as Note[]) : []
              }
              answerInterface={answerInterface}
              onNote={handleDictationNote}
              onDeleteAt={handleDictationDeleteAt}
              onSubmit={handleDictationSubmit}
              onPlayMelody={() => void playMelody(currentMelody)}
            />
          )}

          {activeMode === 'sightSinging' && recipe && (
            <SightSingingView
              recipe={recipe}
              melody={currentMelody}
              onComplete={(v) => void submitAnswer(v)}
            />
          )}

          {activeMode === 'intervalRecognition' && (
            <IntervalPanel
              intervalName={intervalName}
              intervalDir={intervalDir}
              onNameChange={setIntervalName}
              onDirChange={setIntervalDir}
              onSubmit={() => {
                if (!intervalName || !intervalDir) return;
                void submitAnswer({
                  name: intervalName,
                  direction: intervalDir,
                } satisfies IntervalAnswer);
              }}
            />
          )}

          {activeMode === 'scaleDegree' && recipe && (
            <ScaleDegreePanel
              tonic={recipe.tonic}
              mode={recipe.mode}
              allowedDegrees={recipe.allowedScaleDegrees}
              answerInterface={answerInterface}
              onAnswer={handleScaleDegreeAnswer}
            />
          )}
        </div>
      )}

      {phase === 'result' && (
        <div className="card" style={{ padding: '1.5rem 1.25rem' }}>
          <div
            aria-live="polite"
            className={
              lastScore === 1
                ? 'result-verdict result-correct'
                : lastScore === 0.5
                  ? 'result-verdict result-partial'
                  : 'result-verdict result-wrong'
            }
          >
            {lastScore === 1
              ? '✓ Correct'
              : lastScore === 0.5
                ? '△ Partial'
                : '✗ Incorrect'}
          </div>
          <div className="result-meta">Score: {lastScore}</div>

          {activeMode === 'sightSinging' && (
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void playMelody(currentMelody)}
                aria-label="Play reference melody"
              >
                ▶ Play reference
              </button>
            </div>
          )}

          {activeMode === 'dictation' && (
            <DictationDebugPanel
              expected={currentMelody}
              input={lastDictationAnswer}
            />
          )}

          {activeMode === 'dictation' && submissionLimit !== null && (
            <div
              aria-live="polite"
              className="faint tiny"
              style={{ textAlign: 'center', marginTop: 14 }}
            >
              Attempt {submissionsCompleted} of {submissionLimit}
            </div>
          )}

          {activeMode === 'dictation' &&
          submissionLimit !== null &&
          submissionsCompleted >= submissionLimit ? (
            <div style={{ marginTop: 20, textAlign: 'center' }}>
              <h3 style={{ margin: '0 0 8px' }}>Session complete</h3>
              <div style={{ fontSize: '1.4rem', marginBottom: 4, fontWeight: 600 }}>
                <span className="result-correct">{tallyCorrect}</span>
                <span className="muted"> / {submissionLimit}</span>
                <span className="muted" style={{ fontSize: '0.85rem', fontWeight: 400 }}> correct</span>
              </div>
              <div className="faint tiny" style={{ marginBottom: 18 }}>
                <span className="result-correct">✓ {tallyCorrect}</span>
                {'  ·  '}
                <span className="result-wrong">✗ {tallyIncorrect}</span>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                aria-label="Restart session"
                onClick={handleRestart}
              >
                ↻ Restart
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                aria-label="Next attempt"
                onClick={handleNext}
              >
                Next attempt →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
