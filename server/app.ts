import { Hono } from 'hono';
import { setCookie, deleteCookie } from 'hono/cookie';
import type { Store } from './db.ts';
import { UniqueConstraintError } from './db.ts';
import type { DrillRecipe } from '../src/types/recipe';
import type { Folder } from '../src/types/folder';
import type { Attempt } from '../src/types/attempt';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  getUserId,
  hashPassword,
  requireAuth,
  verifyInviteCode,
  verifyPassword,
} from './auth.ts';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

function setSessionCookie(c: Parameters<typeof setCookie>[0], sessionId: string): void {
  setCookie(c, SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
    secure: process.env.NODE_ENV === 'production',
  });
}

function clearSessionCookie(c: Parameters<typeof deleteCookie>[0]): void {
  deleteCookie(c, SESSION_COOKIE, {
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  });
}

export function createApp(store: Store): Hono {
  const app = new Hono();

  // ── auth ───────────────────────────────────────────────────────────────────

  app.post('/api/auth/signup', async (c) => {
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: 'invalid_input', field: 'body' }, 400);
    }

    const invite = process.env.EAR_TRAINING_INVITE_CODE;
    if (!invite || invite.length === 0) {
      return c.json({ error: 'signup_disabled' }, 503);
    }

    const rawEmail = body.email;
    const rawUsername = body.username;
    const rawPassword = body.password;
    const rawInvite = body.inviteCode;

    if (typeof rawEmail !== 'string') {
      return c.json({ error: 'invalid_input', field: 'email' }, 400);
    }
    const email = rawEmail.toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return c.json({ error: 'invalid_input', field: 'email' }, 400);
    }

    if (
      typeof rawUsername !== 'string' ||
      rawUsername.length < 3 ||
      rawUsername.length > 32 ||
      !USERNAME_RE.test(rawUsername)
    ) {
      return c.json({ error: 'invalid_input', field: 'username' }, 400);
    }
    const username = rawUsername;

    if (typeof rawPassword !== 'string' || rawPassword.length < 8) {
      return c.json({ error: 'invalid_input', field: 'password' }, 400);
    }
    const password = rawPassword;

    if (typeof rawInvite !== 'string' || rawInvite.length === 0) {
      return c.json({ error: 'invalid_input', field: 'inviteCode' }, 400);
    }
    if (!verifyInviteCode(rawInvite, invite)) {
      return c.json({ error: 'invalid_invite' }, 401);
    }

    let user: { id: string; email: string; username: string };
    try {
      user = store.createUser({
        email,
        username,
        passwordHash: hashPassword(password),
      });
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        return c.json(
          { error: err.field === 'email' ? 'email_taken' : 'username_taken' },
          409,
        );
      }
      throw err;
    }

    const session = store.createSession(user.id, SESSION_TTL_MS);
    setSessionCookie(c, session.id);
    return c.json({ user }, 201);
  });

  app.post('/api/auth/login', async (c) => {
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: 'invalid_input' }, 400);
    }
    const emailOrUsername = body.emailOrUsername;
    const password = body.password;
    if (
      typeof emailOrUsername !== 'string' ||
      emailOrUsername.length === 0 ||
      typeof password !== 'string' ||
      password.length === 0
    ) {
      return c.json({ error: 'invalid_input' }, 400);
    }

    const byEmail = store.getUserByEmail(emailOrUsername.toLowerCase());
    const user = byEmail ?? store.getUserByUsername(emailOrUsername);
    if (!user) {
      return c.json({ error: 'invalid_credentials' }, 401);
    }
    if (!verifyPassword(password, user.passwordHash)) {
      return c.json({ error: 'invalid_credentials' }, 401);
    }

    const session = store.createSession(user.id, SESSION_TTL_MS);
    setSessionCookie(c, session.id);
    return c.json(
      { user: { id: user.id, email: user.email, username: user.username } },
      200,
    );
  });

  app.post('/api/auth/logout', async (c) => {
    const cookieHeader = c.req.header('cookie') ?? '';
    const match = cookieHeader
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${SESSION_COOKIE}=`));
    if (match) {
      const sessionId = match.slice(SESSION_COOKIE.length + 1);
      try {
        store.deleteSession(sessionId);
      } catch {
        /* ignore */
      }
    }
    clearSessionCookie(c);
    return c.json({ ok: true }, 200);
  });

  app.get('/api/auth/me', (c) => {
    const cookieHeader = c.req.header('cookie') ?? '';
    const match = cookieHeader
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${SESSION_COOKIE}=`));
    if (!match) return c.json({ error: 'unauthenticated' }, 401);
    const sessionId = match.slice(SESSION_COOKIE.length + 1);
    const session = store.getSessionUser(sessionId);
    if (!session) return c.json({ error: 'unauthenticated' }, 401);
    return c.json(
      {
        user: {
          id: session.user.id,
          email: session.user.email,
          username: session.user.username,
        },
      },
      200,
    );
  });

  // ── protected routes ──────────────────────────────────────────────────────
  // Apply `requireAuth` to each protected route group.

  const auth = requireAuth(store);

  // recipes
  app.use('/api/recipes', auth);
  app.use('/api/recipes/*', auth);

  app.get('/api/recipes', (c) => c.json(store.listRecipes(getUserId(c))));

  app.get('/api/recipes/:id', (c) => {
    const r = store.getRecipe(getUserId(c), c.req.param('id'));
    return r ? c.json(r) : c.json({ error: 'not found' }, 404);
  });

  app.put('/api/recipes/:id', async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as DrillRecipe;
    if (body.id !== id) return c.json({ error: 'id mismatch' }, 400);
    store.saveRecipe(getUserId(c), body);
    return c.json({ ok: true });
  });

  app.delete('/api/recipes/:id', (c) => {
    store.delRecipe(getUserId(c), c.req.param('id'));
    return c.json({ ok: true });
  });

  // folders
  app.use('/api/folders', auth);
  app.use('/api/folders/*', auth);

  app.get('/api/folders', (c) => c.json(store.listFolders(getUserId(c))));

  app.get('/api/folders/:id', (c) => {
    const f = store.getFolder(getUserId(c), c.req.param('id'));
    return f ? c.json(f) : c.json({ error: 'not found' }, 404);
  });

  app.put('/api/folders/:id', async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Folder;
    if (body.id !== id) return c.json({ error: 'id mismatch' }, 400);
    store.saveFolder(getUserId(c), body);
    return c.json({ ok: true });
  });

  app.delete('/api/folders/:id', (c) => {
    store.delFolder(getUserId(c), c.req.param('id'));
    return c.json({ ok: true });
  });

  // attempts
  app.use('/api/attempts', auth);
  app.use('/api/attempts/*', auth);

  app.post('/api/attempts', async (c) => {
    const body = (await c.req.json()) as Attempt;
    try {
      store.appendAttempt(getUserId(c), body);
      return c.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'insert failed';
      return c.json({ error: msg }, 409);
    }
  });

  app.get('/api/attempts/recent', (c) => {
    const n = Number(c.req.query('n') ?? '50');
    return c.json(
      store.listRecentAttempts(getUserId(c), Number.isFinite(n) && n > 0 ? n : 50),
    );
  });

  app.get('/api/attempts/by-recipe/:recipeId', (c) =>
    c.json(store.listAttemptsByRecipe(getUserId(c), c.req.param('recipeId'))),
  );

  // streak
  app.use('/api/streak', auth);
  app.use('/api/streak/*', auth);

  app.get('/api/streak', (c) => c.json(store.readStreak(getUserId(c))));

  app.post('/api/streak/tick', async (c) => {
    const body = (await c.req.json()) as { today: string };
    if (!body.today || !/^\d{4}-\d{2}-\d{2}$/.test(body.today)) {
      return c.json({ error: 'today must be YYYY-MM-DD' }, 400);
    }
    return c.json(store.tickStreak(getUserId(c), body.today));
  });

  return app;
}
