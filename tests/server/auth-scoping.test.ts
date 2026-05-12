/**
 * tests/server/auth-scoping.test.ts
 *
 * Contract conformance suite for user-scoped data isolation.
 * Verifies that protected routes:
 *   1. Reject unauthenticated requests with 401.
 *   2. Scope all data to the authenticated user — one user cannot see, modify,
 *      or delete another user's data.
 *
 * Uses two users (alice, bob) created fresh per test.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp } from '../../server/app.ts';
import { Store } from '../../server/db.ts';
import { signupAlice, signupBob, apiRequest } from './helpers.ts';
import type { DrillRecipe } from '../../src/types/recipe.ts';
import type { Folder } from '../../src/types/folder.ts';
import type { Attempt } from '../../src/types/attempt.ts';

// ---------------------------------------------------------------------------
// Per-test setup
// ---------------------------------------------------------------------------

let store: Store;
let app: ReturnType<typeof createApp>;
const INVITE = 'test-invite-code';

beforeEach(() => {
  process.env.EAR_TRAINING_INVITE_CODE = INVITE;
  store = new Store(':memory:');
  app = createApp(store);
});

afterEach(() => {
  store.close();
});

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

function makeRecipe(id: string): DrillRecipe {
  return {
    id,
    tonic: 'C',
    mode: 'major',
    length: 4,
    allowedScaleDegrees: [{ degree: 1, alteration: 'natural' }],
    clef: 'treble',
    createdAt: Date.now(),
  };
}

function makeFolder(id: string, name: string): Folder {
  return { id, name, createdAt: Date.now() };
}

function makeAttempt(id: string, recipeId: string): Attempt {
  return {
    id,
    recipeId,
    mode: 'dictation',
    answerInterface: 'piano',
    melody: [],
    answer: null,
    score: 1,
    startedAt: Date.now(),
    completedAt: Date.now() + 1000,
  };
}

// ===========================================================================
// Unauthenticated access is rejected
// ===========================================================================

describe('Protected routes — 401 without a session cookie', () => {
  const PROTECTED: Array<[string, string, unknown?]> = [
    ['GET',  '/api/recipes',          undefined],
    ['GET',  '/api/folders',          undefined],
    ['POST', '/api/attempts',         { id: 'x', recipeId: 'r', mode: 'dictation', answerInterface: 'piano', melody: [], answer: null, score: 1, startedAt: 1, completedAt: 2 }],
    ['GET',  '/api/attempts/recent',  undefined],
    ['GET',  '/api/streak',           undefined],
    ['POST', '/api/streak/tick',      { today: '2026-01-01' }],
  ];

  for (const [method, path, body] of PROTECTED) {
    it(`${method} ${path} → 401 unauthenticated`, async () => {
      const { res, body: b } = await apiRequest(app, method, path, { body });
      const rb = b as { error: string };
      expect(res.status).toBe(401);
      expect(rb.error).toBe('unauthenticated');
    });
  }
});

// ===========================================================================
// Recipe isolation
// ===========================================================================

describe('Recipe isolation — alice vs bob', () => {
  it("bob's GET /api/recipes returns empty list when only alice has recipes", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice creates a recipe
    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });

    // Bob sees nothing
    const { res, body } = await apiRequest(app, 'GET', '/api/recipes', { cookie: bobCookie });
    expect(res.status).toBe(200);
    const recipes = body as unknown[];
    expect(recipes).toHaveLength(0);
  });

  it("bob's GET /api/recipes/:id for alice's recipe returns 404", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });

    const { res, body } = await apiRequest(app, 'GET', '/api/recipes/r-alice', {
      cookie: bobCookie,
    });
    expect(res.status).toBe(404);
    void body;
  });

  it("bob's DELETE on alice's recipe does not remove it", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice creates recipe
    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });

    // Bob attempts delete
    await apiRequest(app, 'DELETE', '/api/recipes/r-alice', { cookie: bobCookie });

    // Alice still sees her recipe
    const { res, body } = await apiRequest(app, 'GET', '/api/recipes/r-alice', {
      cookie: aliceCookie,
    });
    expect(res.status).toBe(200);
    const recipe = body as { id: string };
    expect(recipe.id).toBe('r-alice');
  });

  it('alice can only see her own recipes, not bobs', async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });
    await apiRequest(app, 'PUT', '/api/recipes/r-bob', {
      cookie: bobCookie,
      body: makeRecipe('r-bob'),
    });

    const { body: aliceBody } = await apiRequest(app, 'GET', '/api/recipes', { cookie: aliceCookie });
    const { body: bobBody } = await apiRequest(app, 'GET', '/api/recipes', { cookie: bobCookie });

    const aliceRecipes = aliceBody as Array<{ id: string }>;
    const bobRecipes = bobBody as Array<{ id: string }>;

    expect(aliceRecipes).toHaveLength(1);
    expect(aliceRecipes[0]!.id).toBe('r-alice');

    expect(bobRecipes).toHaveLength(1);
    expect(bobRecipes[0]!.id).toBe('r-bob');
  });

  it("alice's recipe list is unaffected by bob's PUT", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });

    // Bob creates his own recipe with a different id
    await apiRequest(app, 'PUT', '/api/recipes/r-bob', {
      cookie: bobCookie,
      body: makeRecipe('r-bob'),
    });

    const { body: aliceBody } = await apiRequest(app, 'GET', '/api/recipes', { cookie: aliceCookie });
    const aliceRecipes = aliceBody as Array<{ id: string }>;
    expect(aliceRecipes).toHaveLength(1);
    expect(aliceRecipes[0]!.id).toBe('r-alice');
  });
});

// ===========================================================================
// Folder isolation
// ===========================================================================

describe('Folder isolation — alice vs bob', () => {
  it("bob's GET /api/folders returns empty list when only alice has folders", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/folders/f-alice', {
      cookie: aliceCookie,
      body: makeFolder('f-alice', 'Alice folder'),
    });

    const { res, body } = await apiRequest(app, 'GET', '/api/folders', { cookie: bobCookie });
    expect(res.status).toBe(200);
    const folders = body as unknown[];
    expect(folders).toHaveLength(0);
  });

  it("bob's GET /api/folders/:id for alice's folder returns 404", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/folders/f-alice', {
      cookie: aliceCookie,
      body: makeFolder('f-alice', 'Alice folder'),
    });

    const { res } = await apiRequest(app, 'GET', '/api/folders/f-alice', { cookie: bobCookie });
    expect(res.status).toBe(404);
  });

  it("bob's DELETE on alice's folder does not remove it", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/folders/f-alice', {
      cookie: aliceCookie,
      body: makeFolder('f-alice', 'Alice folder'),
    });

    await apiRequest(app, 'DELETE', '/api/folders/f-alice', { cookie: bobCookie });

    const { res, body } = await apiRequest(app, 'GET', '/api/folders/f-alice', {
      cookie: aliceCookie,
    });
    expect(res.status).toBe(200);
    const folder = body as { id: string };
    expect(folder.id).toBe('f-alice');
  });

  it('each user only sees their own folders', async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/folders/f-alice', {
      cookie: aliceCookie,
      body: makeFolder('f-alice', 'Alice folder'),
    });
    await apiRequest(app, 'PUT', '/api/folders/f-bob', {
      cookie: bobCookie,
      body: makeFolder('f-bob', 'Bob folder'),
    });

    const { body: aliceBody } = await apiRequest(app, 'GET', '/api/folders', { cookie: aliceCookie });
    const { body: bobBody } = await apiRequest(app, 'GET', '/api/folders', { cookie: bobCookie });

    const aliceFolders = aliceBody as Array<{ id: string }>;
    const bobFolders = bobBody as Array<{ id: string }>;

    expect(aliceFolders).toHaveLength(1);
    expect(aliceFolders[0]!.id).toBe('f-alice');

    expect(bobFolders).toHaveLength(1);
    expect(bobFolders[0]!.id).toBe('f-bob');
  });
});

// ===========================================================================
// Attempts isolation
// ===========================================================================

describe('Attempts isolation — alice vs bob', () => {
  it("bob's GET /api/attempts/recent returns empty list when only alice has attempts", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice creates a recipe then appends an attempt
    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });
    await apiRequest(app, 'POST', '/api/attempts', {
      cookie: aliceCookie,
      body: makeAttempt('att-alice-1', 'r-alice'),
    });

    // Bob sees no attempts
    const { res, body } = await apiRequest(app, 'GET', '/api/attempts/recent', {
      cookie: bobCookie,
    });
    expect(res.status).toBe(200);
    const attempts = body as unknown[];
    expect(attempts).toHaveLength(0);
  });

  it('alice sees only her own attempts in /api/attempts/recent', async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });
    await apiRequest(app, 'PUT', '/api/recipes/r-bob', {
      cookie: bobCookie,
      body: makeRecipe('r-bob'),
    });

    await apiRequest(app, 'POST', '/api/attempts', {
      cookie: aliceCookie,
      body: makeAttempt('att-alice-1', 'r-alice'),
    });
    await apiRequest(app, 'POST', '/api/attempts', {
      cookie: bobCookie,
      body: makeAttempt('att-bob-1', 'r-bob'),
    });

    const { body: aliceBody } = await apiRequest(app, 'GET', '/api/attempts/recent', {
      cookie: aliceCookie,
    });
    const { body: bobBody } = await apiRequest(app, 'GET', '/api/attempts/recent', {
      cookie: bobCookie,
    });

    const aliceAttempts = aliceBody as Array<{ id: string }>;
    const bobAttempts = bobBody as Array<{ id: string }>;

    expect(aliceAttempts).toHaveLength(1);
    expect(aliceAttempts[0]!.id).toBe('att-alice-1');

    expect(bobAttempts).toHaveLength(1);
    expect(bobAttempts[0]!.id).toBe('att-bob-1');
  });
});

// ===========================================================================
// Streak isolation
// ===========================================================================

describe('Streak isolation — alice vs bob', () => {
  it("bob's GET /api/streak returns null when only alice has a streak", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice ticks her streak
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: aliceCookie,
      body: { today: '2026-01-01' },
    });

    // Bob sees null streak (no streak yet)
    const { res, body } = await apiRequest(app, 'GET', '/api/streak', { cookie: bobCookie });
    expect(res.status).toBe(200);
    expect(body).toBeNull();
  });

  it("bob's streak tick is independent of alice's streak", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice: 3 consecutive days
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: aliceCookie,
      body: { today: '2026-01-01' },
    });
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: aliceCookie,
      body: { today: '2026-01-02' },
    });
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: aliceCookie,
      body: { today: '2026-01-03' },
    });

    // Bob: first tick ever
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: bobCookie,
      body: { today: '2026-01-03' },
    });

    const { body: aliceStreak } = await apiRequest(app, 'GET', '/api/streak', {
      cookie: aliceCookie,
    });
    const { body: bobStreak } = await apiRequest(app, 'GET', '/api/streak', {
      cookie: bobCookie,
    });

    const alice = aliceStreak as { currentStreak: number; lastPracticeDay: string };
    const bob = bobStreak as { currentStreak: number; lastPracticeDay: string };

    expect(alice.currentStreak).toBe(3);
    expect(alice.lastPracticeDay).toBe('2026-01-03');

    expect(bob.currentStreak).toBe(1);
    expect(bob.lastPracticeDay).toBe('2026-01-03');
  });

  it("alice's streak is unaffected by bob ticking on the same day", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice: 2 consecutive days
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: aliceCookie,
      body: { today: '2026-01-05' },
    });
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: aliceCookie,
      body: { today: '2026-01-06' },
    });

    // Bob ticks the same days
    await apiRequest(app, 'POST', '/api/streak/tick', {
      cookie: bobCookie,
      body: { today: '2026-01-06' },
    });

    const { body: aliceStreak } = await apiRequest(app, 'GET', '/api/streak', {
      cookie: aliceCookie,
    });
    const alice = aliceStreak as { currentStreak: number };
    expect(alice.currentStreak).toBe(2);
  });
});

// ===========================================================================
// Cross-user write attempts (extra hardening)
// ===========================================================================

describe('Cross-user write protection', () => {
  it("bob cannot overwrite alice's recipe via PUT (creates his own scoped copy or 403)", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    const originalRecipe = makeRecipe('shared-id');
    await apiRequest(app, 'PUT', '/api/recipes/shared-id', {
      cookie: aliceCookie,
      body: originalRecipe,
    });

    // Bob tries to overwrite with a modified recipe under the same id
    const tamperedRecipe = { ...originalRecipe, tonic: 'G' };
    await apiRequest(app, 'PUT', '/api/recipes/shared-id', {
      cookie: bobCookie,
      body: tamperedRecipe,
    });

    // Alice's recipe must be unchanged
    const { res, body } = await apiRequest(app, 'GET', '/api/recipes/shared-id', {
      cookie: aliceCookie,
    });
    expect(res.status).toBe(200);
    const recipe = body as { tonic: string };
    expect(recipe.tonic).toBe('C'); // original value, not Bob's 'G'
  });

  it("bob cannot POST an attempt scoped to alice's recipe ID to pollute her history", async () => {
    const { cookie: aliceCookie } = await signupAlice(app);
    const { cookie: bobCookie } = await signupBob(app);

    // Alice creates a recipe
    await apiRequest(app, 'PUT', '/api/recipes/r-alice', {
      cookie: aliceCookie,
      body: makeRecipe('r-alice'),
    });

    // Bob posts an attempt referencing Alice's recipe id
    // (server should scope it to Bob, or reject — either way Alice's /recent is clean)
    await apiRequest(app, 'POST', '/api/attempts', {
      cookie: bobCookie,
      body: makeAttempt('att-bob-sneaky', 'r-alice'),
    });

    // Alice's recent attempts should not include Bob's attempt
    const { body: aliceAttempts } = await apiRequest(app, 'GET', '/api/attempts/recent', {
      cookie: aliceCookie,
    });
    const attempts = aliceAttempts as Array<{ id: string }>;
    const ids = attempts.map((a) => a.id);
    expect(ids).not.toContain('att-bob-sneaky');
  });
});
