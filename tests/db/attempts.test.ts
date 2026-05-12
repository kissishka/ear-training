/**
 * Integration tests for the attempts DAO against the in-memory SQLite server.
 */
import { describe, it, expect } from 'vitest';
import { append, listRecent, listByRecipe } from '../../src/db/attempts';
import type { Attempt } from '../../src/types/attempt';

function makeAttempt(overrides: Partial<Attempt> & { id: string }): Attempt {
  return {
    recipeId: 'recipe-1',
    mode: 'dictation',
    answerInterface: 'piano',
    melody: [],
    answer: null,
    score: 1,
    startedAt: 1_000,
    completedAt: 2_000,
    ...overrides,
  };
}

const A1 = makeAttempt({ id: 'a1', recipeId: 'recipe-1', completedAt: 1_000, score: 1 });
const A2 = makeAttempt({ id: 'a2', recipeId: 'recipe-1', completedAt: 2_000, score: 0 });
const A3 = makeAttempt({ id: 'a3', recipeId: 'recipe-2', completedAt: 3_000, score: 0.5 });
const A4 = makeAttempt({ id: 'a4', recipeId: 'recipe-1', completedAt: 4_000, score: 1 });

describe('append()', () => {
  it('stores an attempt with all required fields', async () => {
    await append(A1);
    const results = await listRecent(10);
    expect(results).toHaveLength(1);
    const stored = results[0];
    expect(stored?.id).toBe('a1');
    expect(stored?.recipeId).toBe('recipe-1');
    expect(stored?.mode).toBe('dictation');
    expect(stored?.answerInterface).toBe('piano');
    expect(stored?.score).toBe(1);
    expect(stored?.completedAt).toBe(1_000);
  });

  it('rejects a duplicate id', async () => {
    await append(A1);
    await expect(append(A1)).rejects.toThrow();
  });
});

describe('listRecent(limit)', () => {
  it('returns empty array when no attempts exist', async () => {
    expect(await listRecent(10)).toEqual([]);
  });

  it('returns attempts newest-first', async () => {
    await append(A1);
    await append(A3);
    await append(A2);
    const results = await listRecent(10);
    expect(results.map((a) => a.completedAt)).toEqual([3_000, 2_000, 1_000]);
  });

  it('honours the limit parameter', async () => {
    await append(A1);
    await append(A2);
    await append(A3);
    await append(A4);
    const results = await listRecent(2);
    expect(results).toHaveLength(2);
    expect(results[0]?.id).toBe('a4');
    expect(results[1]?.id).toBe('a3');
  });

  it('returns all attempts when limit exceeds total count', async () => {
    await append(A1);
    await append(A2);
    expect(await listRecent(100)).toHaveLength(2);
  });
});

describe('listByRecipe(recipeId)', () => {
  it('returns empty array for unknown recipe id', async () => {
    expect(await listByRecipe('unknown')).toEqual([]);
  });

  it('returns only attempts belonging to the given recipe', async () => {
    await append(A1);
    await append(A2);
    await append(A3);
    await append(A4);

    const results = await listByRecipe('recipe-1');
    expect(results).toHaveLength(3);
    expect(results.every((a) => a.recipeId === 'recipe-1')).toBe(true);
  });

  it('does not return attempts from other recipes', async () => {
    await append(A1);
    await append(A3);

    const results = await listByRecipe('recipe-2');
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe('a3');
  });
});
