/**
 * BuilderPage — Phase 6 (Task #6, S6.1–S6.3).
 *
 * Form for creating a new DrillRecipe:
 *  - Tonic dropdown (12 chromatic values)
 *  - Mode toggle (major / minor)
 *  - Length slider (2–16)
 *  - Checkbox grid for allowed scale degrees
 *      · Default: all 7 diatonic degrees for the chosen mode
 *      · "Show chromatic options" toggle reveals flat/sharp alterations
 *  - Validation: length 2–16, ≥1 degree selected
 *  - Save → recipesStore.saveRecipe → IndexedDB
 *    (navigator.storage.persist() is requested on the first save — R9 mitigation,
 *    handled inside the DAO/store layer)
 */
import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { Note as TonalNote } from 'tonal';
import { useRecipesStore } from '../store/recipesStore';
import { scaleFor, pitchFor } from '../music/tonality';
import { degreeLabel } from '../music/degreeLabel';
import {
  DEFAULT_LOW_NOTE,
  DEFAULT_HIGH_NOTE,
} from '../music/melodyGenerator';
import type { ModeName, ScaleDegree, ScaleDegreeNumber, Alteration, Clef } from '../types/recipe';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TONICS = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

const NOTE_OPTIONS: ReadonlyArray<{ name: string; midi: number }> = (() => {
  const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const list: { name: string; midi: number }[] = [];
  for (let octave = 3; octave <= 6; octave++) {
    for (const pc of PITCH_CLASSES) {
      const name = `${pc}${octave}`;
      const midi = TonalNote.midi(name);
      if (midi !== null && midi !== undefined) {
        list.push({ name, midi });
      }
      if (octave === 6 && pc === 'C') break;
    }
    if (octave === 6) break;
  }
  return list;
})();

interface DegreeOption {
  degree: ScaleDegreeNumber;
  alteration: Alteration;
}

const BASIC_OPTIONS: DegreeOption[] = (
  [1, 2, 3, 4, 5, 6, 7] as ScaleDegreeNumber[]
).map((degree) => ({ degree, alteration: 'natural' as Alteration }));

const CHROMATIC_OPTIONS: DegreeOption[] = [
  { degree: 1, alteration: 'sharp' },
  { degree: 2, alteration: 'flat' },
  { degree: 2, alteration: 'sharp' },
  { degree: 3, alteration: 'flat' },
  { degree: 4, alteration: 'sharp' },
  { degree: 5, alteration: 'flat' },
  { degree: 5, alteration: 'sharp' },
  { degree: 6, alteration: 'flat' },
  { degree: 6, alteration: 'sharp' },
  { degree: 7, alteration: 'flat' },
];

function degreeKey(d: DegreeOption): string {
  return `${d.degree}-${d.alteration}`;
}

function optionLabel(opt: DegreeOption): string {
  return degreeLabel(opt);
}

function defaultSelectedKeys(mode: ModeName): Set<string> {
  return new Set(scaleFor('C', mode).map(degreeKey));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function BuilderPage() {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id: string }>();
  const isEditing = Boolean(editId);
  const saveRecipe = useRecipesStore((s) => s.saveRecipe);
  const recipes = useRecipesStore((s) => s.recipes);
  const recipesLoaded = useRecipesStore((s) => s.loaded);
  const loadRecipes = useRecipesStore((s) => s.load);

  const [name, setName] = useState<string>('');
  const [tonic, setTonic] = useState<string>('C');
  const [mode, setMode] = useState<ModeName>('major');
  const [length, setLength] = useState<number>(8);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    () => defaultSelectedKeys('major'),
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [lowNote, setLowNote] = useState<string>(DEFAULT_LOW_NOTE);
  const [highNote, setHighNote] = useState<string>(DEFAULT_HIGH_NOTE);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [seededEditId, setSeededEditId] = useState<string | null>(null);

  const lowMidi = useMemo(
    () => NOTE_OPTIONS.find((n) => n.name === lowNote)?.midi ?? -1,
    [lowNote],
  );
  const highMidi = useMemo(
    () => NOTE_OPTIONS.find((n) => n.name === highNote)?.midi ?? -1,
    [highNote],
  );

  useEffect(() => {
    void loadRecipes();
  }, [loadRecipes]);

  const notFound =
    isEditing && recipesLoaded && !recipes.some((r) => r.id === editId);

  // Seed form fields from the existing recipe when entering edit mode.
  // Uses render-time conditional setState (React's recommended alternative to
  // effects for "adjust state when a prop changes" — avoids cascading renders).
  if (isEditing && recipesLoaded && seededEditId !== editId) {
    const existing = recipes.find((r) => r.id === editId);
    if (existing) {
      setSeededEditId(editId ?? null);
      setName(existing.name ?? '');
      setTonic(existing.tonic);
      setMode(existing.mode);
      setLength(existing.length);
      setSelectedKeys(new Set(existing.allowedScaleDegrees.map(degreeKey)));
      if (existing.lowNote) setLowNote(existing.lowNote);
      if (existing.highNote) setHighNote(existing.highNote);
      const hasChromatic = existing.allowedScaleDegrees.some(
        (d) => d.alteration !== 'natural',
      );
      if (hasChromatic) setShowAdvanced(true);
    }
  }

  function handleModeChange(nextMode: ModeName) {
    setMode(nextMode);
    setSelectedKeys(defaultSelectedKeys(nextMode));
  }

  function toggleDegree(opt: DegreeOption) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      const k = degreeKey(opt);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  function buildAllowedDegrees(): ScaleDegree[] {
    return [...BASIC_OPTIONS, ...CHROMATIC_OPTIONS].filter((opt) =>
      selectedKeys.has(degreeKey(opt)),
    );
  }

  function validate(): string | null {
    if (length < 2 || length > 16) return 'Length must be between 2 and 16.';
    if (selectedKeys.size === 0) return 'Select at least one scale degree.';
    if (lowMidi < 0 || highMidi < 0) return 'Invalid note name.';
    if (lowMidi >= highMidi) return 'Lowest note must be below highest note.';
    const allowed = buildAllowedDegrees();
    const tonicMidi = pitchFor(tonic, { degree: 1, alteration: 'natural' }, 0);
    const fits = allowed.some((degree) =>
      [-2, -1, 0, 1, 2].some((oct) => {
        const semitones = pitchFor(tonic, degree, oct) - tonicMidi;
        return semitones >= lowMidi - tonicMidi && semitones <= highMidi - tonicMidi;
      }),
    );
    if (!fits) return 'No selected scale degree fits within the chosen range.';
    return null;
  }

  async function handleSave() {
    setSaveError(null);
    const err = validate();
    if (err) {
      setSaveError(err);
      return;
    }

    const existing = isEditing
      ? recipes.find((r) => r.id === editId)
      : undefined;

    const trimmedName = name.trim();
    const recipe = {
      id: existing?.id ?? uuidv4(),
      ...(trimmedName ? { name: trimmedName } : {}),
      tonic,
      mode,
      length,
      allowedScaleDegrees: buildAllowedDegrees(),
      clef: 'treble' as Clef,
      createdAt: existing?.createdAt ?? Date.now(),
      folderId: existing?.folderId,
      lowNote,
      highNote,
    };

    try {
      await saveRecipe(recipe);
      setSaved(true);
      setTimeout(() => navigate('/'), 700);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Save failed.');
    }
  }

  const visibleOptions = showAdvanced
    ? [...BASIC_OPTIONS, ...CHROMATIC_OPTIONS]
    : BASIC_OPTIONS;

  if (isEditing && notFound) {
    return (
      <div className="app-shell">
        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Link to="/" className="btn btn-ghost btn-sm" aria-label="Back to home">← Home</Link>
            <h1 style={{ fontSize: '1.4rem' }}>Recipe not found</h1>
          </div>
        </div>
        <div className="card" style={{ padding: '1.25rem' }}>
          <p className="muted">That recipe no longer exists.</p>
        </div>
      </div>
    );
  }

  if (isEditing && seededEditId !== editId) {
    return (
      <div className="app-shell">
        <p className="muted">Loading recipe…</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/" className="btn btn-ghost btn-sm" aria-label="Back to home">← Home</Link>
          <h1 style={{ fontSize: '1.4rem' }}>{isEditing ? 'Edit Recipe' : 'New Recipe'}</h1>
        </div>
      </div>

      <div className="card" style={{ padding: '1.25rem 1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {/* ── Name ──────────────────────────────────────────────── */}
        <section>
          <h2 className="section-title">Name <span className="faint" style={{ fontWeight: 400 }}>(optional)</span></h2>
          <input
            id="recipe-name"
            type="text"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Major triad warm-up"
            aria-label="Recipe name"
            maxLength={60}
          />
        </section>

        {/* ── Tonic ─────────────────────────────────────────────── */}
        <section>
          <h2 className="section-title">Tonic</h2>
          <select
            id="tonic-select"
            className="input"
            value={tonic}
            onChange={(e) => setTonic(e.target.value)}
            aria-label="Tonic"
          >
            {TONICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </section>

        {/* ── Mode ──────────────────────────────────────────────── */}
        <section>
          <h2 className="section-title">Mode</h2>
          <div role="group" aria-label="Mode" style={{ display: 'flex', gap: 6 }}>
            {(['major', 'minor'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className="btn-toggle"
                aria-pressed={mode === m}
                onClick={() => handleModeChange(m)}
              >
                {m.charAt(0).toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        </section>

        {/* ── Length ────────────────────────────────────────────── */}
        <section>
          <h2 className="section-title">Length: <span style={{ color: 'var(--text)', fontWeight: 600 }}>{length} notes</span></h2>
          <input
            id="length-slider"
            aria-label="Length"
            type="range"
            min={2}
            max={16}
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--accent)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-faint)', marginTop: 4 }}>
            <span>2</span><span>16</span>
          </div>
        </section>

        {/* ── Scale degrees ─────────────────────────────────────── */}
        <section>
          <h2 className="section-title">Allowed Scale Degrees</h2>
          <div
            role="group"
            aria-label="Allowed scale degrees"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
          >
            {visibleOptions.map((opt) => {
              const k = degreeKey(opt);
              const checked = selectedKeys.has(k);
              return (
                <label
                  key={k}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    border: checked ? '1px solid var(--accent)' : '1px solid var(--border-strong)',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    background: checked ? 'var(--accent-bg)' : 'var(--bg-elev)',
                    color: checked ? 'var(--accent)' : 'var(--text)',
                    fontWeight: checked ? 600 : 500,
                    userSelect: 'none',
                    fontSize: '0.88rem',
                    transition: 'background 120ms, border-color 120ms, color 120ms',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDegree(opt)}
                    style={{ margin: 0, accentColor: 'var(--accent)' }}
                    aria-label={optionLabel(opt)}
                  />
                  {optionLabel(opt)}
                </label>
              );
            })}
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowAdvanced((v) => !v)}
            style={{ marginTop: 10 }}
          >
            {showAdvanced ? '▲ Hide chromatic options' : '▼ Show chromatic options'}
          </button>
        </section>

        {/* ── Pitch range ───────────────────────────────────────── */}
        <section>
          <h2 className="section-title">Pitch Range</h2>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field">
              Lowest note
              <select
                className="input"
                aria-label="Lowest note"
                value={lowNote}
                onChange={(e) => setLowNote(e.target.value)}
              >
                {NOTE_OPTIONS.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Highest note
              <select
                className="input"
                aria-label="Highest note"
                value={highNote}
                onChange={(e) => setHighNote(e.target.value)}
              >
                {NOTE_OPTIONS.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="faint tiny" style={{ marginTop: 8 }}>
            Notes generated for this recipe stay between {lowNote} and {highNote}.
          </div>
        </section>

        {/* ── Validation error ──────────────────────────────────── */}
        {saveError && (
          <div role="alert" className="alert-error">
            {saveError}
          </div>
        )}

        {/* ── Actions ───────────────────────────────────────────── */}
        <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => { void handleSave(); }}
            disabled={saved}
            aria-label={isEditing ? 'Save changes' : 'Save recipe'}
          >
            {saved ? 'Saved ✓' : isEditing ? 'Save Changes' : 'Save Recipe'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-lg"
            onClick={() => navigate('/')}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
