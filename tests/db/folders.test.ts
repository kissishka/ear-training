/**
 * Integration tests for the folders DAO + delete-cascade behaviour.
 */
import { describe, it, expect } from 'vitest';
import { list, get, save, del } from '../../src/db/folders';
import { save as saveRecipe, get as getRecipe } from '../../src/db/recipes';
import type { Folder } from '../../src/types/folder';
import type { DrillRecipe } from '../../src/types/recipe';

const F_A: Folder = { id: 'folder-a', name: 'Major scales', createdAt: 1_000 };
const F_B: Folder = { id: 'folder-b', name: 'Intervals', createdAt: 2_000 };

const RECIPE_IN_A: DrillRecipe = {
  id: 'r1',
  tonic: 'C',
  mode: 'major',
  length: 4,
  allowedScaleDegrees: [{ degree: 1, alteration: 'natural' }],
  clef: 'treble',
  createdAt: 10,
  folderId: 'folder-a',
};

describe('list()', () => {
  it('returns empty array when no folders exist', async () => {
    expect(await list()).toEqual([]);
  });

  it('returns folders ordered by createdAt', async () => {
    await save(F_B);
    await save(F_A);
    const folders = await list();
    expect(folders.map((f) => f.id)).toEqual(['folder-a', 'folder-b']);
  });
});

describe('get()', () => {
  it('returns undefined for an unknown id', async () => {
    expect(await get('nonexistent')).toBeUndefined();
  });

  it('returns the folder after save', async () => {
    await save(F_A);
    expect(await get('folder-a')).toEqual(F_A);
  });
});

describe('save()', () => {
  it('overwrites existing folder on second save with same id', async () => {
    await save(F_A);
    await save({ ...F_A, name: 'Renamed' });
    expect((await get('folder-a'))?.name).toBe('Renamed');
    expect(await list()).toHaveLength(1);
  });
});

describe('del() — cascade unfile', () => {
  it('removes the folder', async () => {
    await save(F_A);
    await del('folder-a');
    expect(await get('folder-a')).toBeUndefined();
  });

  it('unfiles recipes that reference the deleted folder (sets folderId to null)', async () => {
    await save(F_A);
    await saveRecipe(RECIPE_IN_A);
    expect((await getRecipe('r1'))?.folderId).toBe('folder-a');

    await del('folder-a');

    const recipe = await getRecipe('r1');
    expect(recipe).toBeDefined();
    expect(recipe?.folderId ?? null).toBeNull();
  });

  it('is a no-op for a non-existent id', async () => {
    await save(F_A);
    await del('does-not-exist');
    expect(await list()).toHaveLength(1);
  });
});
