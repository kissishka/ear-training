// Phase 1 smoke test — verifies test environment and type imports work
import { describe, it, expect } from 'vitest';
import type { DrillRecipe } from '../src/types/recipe';
import type { Note } from '../src/types/note';
import type { GeneratedMelody } from '../src/types/melody';
import type { Attempt } from '../src/types/attempt';

describe('scaffold smoke', () => {
  it('in-memory SQLite test server is wired (fetch returns from /api)', async () => {
    const res = await fetch('/api/recipes');
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual([]);
  });

  it('type imports resolve without errors', () => {
    // Type-level check — if these compile the types are reachable
    const _recipe: Partial<DrillRecipe> = { tonic: 'C', mode: 'major' };
    const _note: Partial<Note> = { pitch: 60, solfege: 'do' };
    const _melody: GeneratedMelody = [];
    const _attempt: Partial<Attempt> = { mode: 'dictation', score: 1 };
    expect(_recipe.tonic).toBe('C');
    expect(_note.pitch).toBe(60);
    expect(_melody).toHaveLength(0);
    expect(_attempt.score).toBe(1);
  });
});
