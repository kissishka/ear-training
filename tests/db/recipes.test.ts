/**
 * Integration tests for the recipes DAO.
 *
 * The DAO is a thin fetch wrapper; tests hit an in-memory SQLite-backed Hono
 * server installed by src/test-setup.ts. The setup also re-creates the DB
 * before every test.
 */
import { describe, it, expect } from 'vitest';
import { list, get, save, del } from '../../src/db/recipes';
import type { DrillRecipe } from '../../src/types/recipe';

const RECIPE_A: DrillRecipe = {
  id: 'recipe-a',
  tonic: 'C',
  mode: 'major',
  length: 4,
  allowedScaleDegrees: [{ degree: 1, alteration: 'natural' }],
  clef: 'treble',
  createdAt: 1_000,
};

const RECIPE_B: DrillRecipe = {
  id: 'recipe-b',
  tonic: 'G',
  mode: 'minor',
  length: 8,
  allowedScaleDegrees: [
    { degree: 1, alteration: 'natural' },
    { degree: 5, alteration: 'natural' },
  ],
  clef: 'treble',
  createdAt: 2_000,
};

describe('list()', () => {
  it('returns empty array when no recipes exist', async () => {
    expect(await list()).toEqual([]);
  });

  it('returns all saved recipes ordered by createdAt', async () => {
    await save(RECIPE_B);
    await save(RECIPE_A);
    const recipes = await list();
    expect(recipes).toHaveLength(2);
    expect(recipes[0]?.id).toBe('recipe-a');
    expect(recipes[1]?.id).toBe('recipe-b');
  });
});

describe('get()', () => {
  it('returns undefined for an unknown id', async () => {
    expect(await get('nonexistent')).toBeUndefined();
  });

  it('returns the recipe after save', async () => {
    await save(RECIPE_A);
    const result = await get('recipe-a');
    expect(result).toEqual(RECIPE_A);
  });

  it('round-trips optional fields', async () => {
    const full: DrillRecipe = {
      ...RECIPE_A,
      name: 'My Recipe',
      folderId: 'folder-1',
      lowNote: 'G3',
      highNote: 'E5',
    };
    await save(full);
    expect(await get('recipe-a')).toEqual(full);
  });
});

describe('save()', () => {
  it('overwrites an existing recipe on second save with same id', async () => {
    await save(RECIPE_A);
    const updated = { ...RECIPE_A, tonic: 'F' };
    await save(updated);
    const result = await get('recipe-a');
    expect(result?.tonic).toBe('F');
    expect(await list()).toHaveLength(1);
  });
});

describe('del()', () => {
  it('removes the recipe', async () => {
    await save(RECIPE_A);
    await del('recipe-a');
    expect(await get('recipe-a')).toBeUndefined();
    expect(await list()).toHaveLength(0);
  });

  it('is a no-op for a non-existent id', async () => {
    await save(RECIPE_A);
    await del('does-not-exist');
    expect(await list()).toHaveLength(1);
  });
});
