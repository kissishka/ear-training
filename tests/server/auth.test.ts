/**
 * tests/server/auth.test.ts
 *
 * Contract conformance suite for the auth API layer.
 * Covers: POST /api/auth/signup, POST /api/auth/login,
 *         POST /api/auth/logout, GET /api/auth/me
 *
 * Each test gets a fresh :memory: Store so there is no cross-test state.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp } from '../../server/app.ts';
import { Store } from '../../server/db.ts';
import { authedHeaders, signupUser, login } from './helpers.ts';

// ---------------------------------------------------------------------------
// Per-test setup: fresh env + fresh in-memory store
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
// Helper: perform a default valid signup
// ---------------------------------------------------------------------------

async function defaultSignup(overrides?: {
  email?: string;
  username?: string;
  password?: string;
  inviteCode?: string;
}) {
  return signupUser(app, {
    email: 'user@example.com',
    username: 'testuser',
    password: 'password123',
    inviteCode: INVITE,
    ...overrides,
  });
}

// ===========================================================================
// Signup
// ===========================================================================

describe('Signup — POST /api/auth/signup', () => {
  // -------------------------------------------------------------------------
  // Success path
  // -------------------------------------------------------------------------

  it('201 with user body and Set-Cookie on valid input', async () => {
    const { res, body, cookie } = await defaultSignup();
    const b = body as { user: { id: string; email: string; username: string } };

    expect(res.status).toBe(201);

    // Response shape
    expect(b.user).toBeDefined();
    expect(typeof b.user.id).toBe('string');
    expect(b.user.id.length).toBeGreaterThan(0);
    expect(b.user.email).toBe('user@example.com');
    expect(b.user.username).toBe('testuser');

    // Cookie present and HttpOnly
    const rawCookie = res.headers.get('set-cookie') ?? '';
    expect(rawCookie).toContain('ear_session=');
    expect(rawCookie.toLowerCase()).toContain('httponly');

    // Token is a 32-byte hex string (64 chars)
    expect(cookie).not.toBeNull();
    expect(cookie!.length).toBe(64);
    expect(/^[0-9a-f]{64}$/.test(cookie!)).toBe(true);
  });

  it('email is stored lowercased', async () => {
    const { body } = await signupUser(app, {
      email: 'User@Example.COM',
      username: 'caseuser',
      password: 'password123',
      inviteCode: INVITE,
    });
    const b = body as { user: { email: string } };
    expect(b.user.email).toBe('user@example.com');
  });

  // -------------------------------------------------------------------------
  // Cookie attributes
  // -------------------------------------------------------------------------

  it('Set-Cookie contains SameSite=Lax, Path=/, and Max-Age=2592000', async () => {
    const { res } = await defaultSignup();
    const rawCookie = (res.headers.get('set-cookie') ?? '').toLowerCase();
    expect(rawCookie).toContain('samesite=lax');
    expect(rawCookie).toContain('path=/');
    expect(rawCookie).toContain('max-age=2592000');
  });

  // -------------------------------------------------------------------------
  // 503 signup_disabled
  // -------------------------------------------------------------------------

  it('503 signup_disabled when EAR_TRAINING_INVITE_CODE is unset', async () => {
    const saved = process.env.EAR_TRAINING_INVITE_CODE;
    delete process.env.EAR_TRAINING_INVITE_CODE;
    try {
      const { res, body } = await defaultSignup();
      const b = body as { error: string };
      expect(res.status).toBe(503);
      expect(b.error).toBe('signup_disabled');
    } finally {
      if (saved !== undefined) process.env.EAR_TRAINING_INVITE_CODE = saved;
    }
  });

  it('503 signup_disabled when EAR_TRAINING_INVITE_CODE is empty string', async () => {
    const saved = process.env.EAR_TRAINING_INVITE_CODE;
    process.env.EAR_TRAINING_INVITE_CODE = '';
    try {
      const { res, body } = await defaultSignup();
      const b = body as { error: string };
      expect(res.status).toBe(503);
      expect(b.error).toBe('signup_disabled');
    } finally {
      process.env.EAR_TRAINING_INVITE_CODE = saved;
    }
  });

  // -------------------------------------------------------------------------
  // 401 invalid_invite
  // -------------------------------------------------------------------------

  it('401 invalid_invite when inviteCode is wrong', async () => {
    const { res, body } = await defaultSignup({ inviteCode: 'wrong-code' });
    const b = body as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('invalid_invite');
  });

  it('rejects when inviteCode is empty string (400 invalid_input or 401 invalid_invite)', async () => {
    const { res, body } = await defaultSignup({ inviteCode: '' });
    const b = body as { error: string };
    // An empty invite code may be treated as bad input (400) or as a wrong invite (401).
    // Both are acceptable — the key requirement is that the request is rejected.
    expect([400, 401]).toContain(res.status);
    expect(['invalid_input', 'invalid_invite']).toContain(b.error);
  });

  // -------------------------------------------------------------------------
  // 400 invalid_input — email
  // -------------------------------------------------------------------------

  it('400 invalid_input with field=email when email is missing', async () => {
    const res = await app.request('/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'testuser', password: 'password123', inviteCode: INVITE }),
    });
    const b = (await res.json()) as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('email');
  });

  it('400 invalid_input with field=email when email has no @', async () => {
    const { res, body } = await defaultSignup({ email: 'notanemail' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('email');
  });

  it('400 invalid_input with field=email when email has spaces', async () => {
    const { res, body } = await defaultSignup({ email: 'bad email@x.com' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('email');
  });

  it('400 invalid_input with field=email when email missing domain', async () => {
    const { res, body } = await defaultSignup({ email: 'user@' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('email');
  });

  // -------------------------------------------------------------------------
  // 400 invalid_input — username
  // -------------------------------------------------------------------------

  it('400 invalid_input with field=username when username is missing', async () => {
    const res = await app.request('/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'user@example.com', password: 'password123', inviteCode: INVITE }),
    });
    const b = (await res.json()) as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('username');
  });

  it('400 invalid_input with field=username when username is too short (< 3 chars)', async () => {
    const { res, body } = await defaultSignup({ username: 'ab' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('username');
  });

  it('400 invalid_input with field=username when username is too long (> 32 chars)', async () => {
    const { res, body } = await defaultSignup({ username: 'a'.repeat(33) });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('username');
  });

  it('400 invalid_input with field=username when username contains spaces', async () => {
    const { res, body } = await defaultSignup({ username: 'bad user' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('username');
  });

  it('400 invalid_input with field=username when username contains special chars', async () => {
    const { res, body } = await defaultSignup({ username: 'user@name!' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('username');
  });

  // -------------------------------------------------------------------------
  // 400 invalid_input — password
  // -------------------------------------------------------------------------

  it('400 invalid_input with field=password when password is missing', async () => {
    const res = await app.request('/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'user@example.com', username: 'testuser', inviteCode: INVITE }),
    });
    const b = (await res.json()) as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('password');
  });

  it('400 invalid_input with field=password when password is < 8 chars', async () => {
    const { res, body } = await defaultSignup({ password: 'short' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('password');
  });

  it('400 invalid_input with field=password when password is exactly 7 chars', async () => {
    const { res, body } = await defaultSignup({ password: '1234567' });
    const b = body as { error: string; field?: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
    expect(b.field).toBe('password');
  });

  it('201 when password is exactly 8 chars (boundary)', async () => {
    const { res } = await defaultSignup({ password: '12345678' });
    expect(res.status).toBe(201);
  });

  // -------------------------------------------------------------------------
  // 409 conflicts
  // -------------------------------------------------------------------------

  it('409 email_taken on second signup with same email', async () => {
    await defaultSignup();
    const { res, body } = await signupUser(app, {
      email: 'user@example.com',
      username: 'otheruser',
      password: 'password123',
      inviteCode: INVITE,
    });
    const b = body as { error: string };
    expect(res.status).toBe(409);
    expect(b.error).toBe('email_taken');
  });

  it('409 username_taken on second signup with same username', async () => {
    await defaultSignup();
    const { res, body } = await signupUser(app, {
      email: 'other@example.com',
      username: 'testuser',
      password: 'password123',
      inviteCode: INVITE,
    });
    const b = body as { error: string };
    expect(res.status).toBe(409);
    expect(b.error).toBe('username_taken');
  });

  it('409 email_taken is case-insensitive: Alice@Example.com conflicts with alice@example.com', async () => {
    await signupUser(app, {
      email: 'Alice@Example.com',
      username: 'alice',
      password: 'password123',
      inviteCode: INVITE,
    });
    const { res, body } = await signupUser(app, {
      email: 'alice@example.com',
      username: 'alice2',
      password: 'password123',
      inviteCode: INVITE,
    });
    const b = body as { error: string };
    expect(res.status).toBe(409);
    expect(b.error).toBe('email_taken');
  });
});

// ===========================================================================
// Login
// ===========================================================================

describe('Login — POST /api/auth/login', () => {
  beforeEach(async () => {
    // Seed one user
    await defaultSignup();
  });

  it('200 + user body + Set-Cookie when logging in by email', async () => {
    const { res, body, cookie } = await login(app, 'user@example.com', 'password123');
    const b = body as { user: { id: string; email: string; username: string } };
    expect(res.status).toBe(200);
    expect(b.user).toBeDefined();
    expect(b.user.email).toBe('user@example.com');
    expect(b.user.username).toBe('testuser');
    expect(cookie).not.toBeNull();
    const rawCookie = res.headers.get('set-cookie') ?? '';
    expect(rawCookie).toContain('ear_session=');
    expect(rawCookie.toLowerCase()).toContain('httponly');
  });

  it('200 when logging in by username', async () => {
    const { res, body, cookie } = await login(app, 'testuser', 'password123');
    const b = body as { user: { username: string } };
    expect(res.status).toBe(200);
    expect(b.user.username).toBe('testuser');
    expect(cookie).not.toBeNull();
  });

  it('200 when logging in with uppercase email (case-insensitive lookup)', async () => {
    const { res, cookie } = await login(app, 'USER@EXAMPLE.COM', 'password123');
    expect(res.status).toBe(200);
    expect(cookie).not.toBeNull();
  });

  it('401 invalid_credentials on wrong password', async () => {
    const { res, body } = await login(app, 'user@example.com', 'wrongpassword');
    const b = body as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('invalid_credentials');
  });

  it('401 invalid_credentials on unknown email (no enumeration)', async () => {
    const { res, body } = await login(app, 'unknown@example.com', 'password123');
    const b = body as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('invalid_credentials');
  });

  it('401 invalid_credentials on unknown username (no enumeration)', async () => {
    const { res, body } = await login(app, 'ghostuser', 'password123');
    const b = body as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('invalid_credentials');
  });

  it('400 invalid_input when emailOrUsername is missing', async () => {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'password123' }),
    });
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
  });

  it('400 invalid_input when password is missing', async () => {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ emailOrUsername: 'testuser' }),
    });
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
  });

  it('400 invalid_input when body is empty object', async () => {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(b.error).toBe('invalid_input');
  });

  it('login issues a fresh session token distinct from signup token', async () => {
    const { cookie: signupCookie } = await signupUser(app, {
      email: 'fresh@example.com',
      username: 'freshuser',
      password: 'password123',
      inviteCode: INVITE,
    });
    const { cookie: loginCookie } = await login(app, 'freshuser', 'password123');
    expect(loginCookie).not.toBeNull();
    // Tokens should be distinct (two different sessions)
    expect(loginCookie).not.toBe(signupCookie);
  });
});

// ===========================================================================
// Logout
// ===========================================================================

describe('Logout — POST /api/auth/logout', () => {
  it('200 { ok: true } even without a cookie', async () => {
    const res = await app.request('/api/auth/logout', { method: 'POST' });
    const b = (await res.json()) as { ok: boolean };
    expect(res.status).toBe(200);
    expect(b.ok).toBe(true);
  });

  it('200 { ok: true } when called with a valid session cookie', async () => {
    const { cookie } = await defaultSignup();
    const res = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: authedHeaders(cookie!),
    });
    const b = (await res.json()) as { ok: boolean };
    expect(res.status).toBe(200);
    expect(b.ok).toBe(true);
  });

  it('clears the cookie via Max-Age=0 on logout', async () => {
    const { cookie } = await defaultSignup();
    const res = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: authedHeaders(cookie!),
    });
    const rawCookie = (res.headers.get('set-cookie') ?? '').toLowerCase();
    expect(rawCookie).toContain('max-age=0');
  });

  it('session cookie no longer authenticates /api/auth/me after logout', async () => {
    const { cookie } = await defaultSignup();

    // Confirm authenticated before logout
    const meBeforeRes = await app.request('/api/auth/me', {
      headers: authedHeaders(cookie!),
    });
    expect(meBeforeRes.status).toBe(200);

    // Logout
    await app.request('/api/auth/logout', {
      method: 'POST',
      headers: authedHeaders(cookie!),
    });

    // Same token should now be rejected
    const meAfterRes = await app.request('/api/auth/me', {
      headers: authedHeaders(cookie!),
    });
    const b = (await meAfterRes.json()) as { error: string };
    expect(meAfterRes.status).toBe(401);
    expect(b.error).toBe('unauthenticated');
  });
});

// ===========================================================================
// /api/auth/me
// ===========================================================================

describe('/api/auth/me — GET', () => {
  it('401 unauthenticated with no cookie', async () => {
    const res = await app.request('/api/auth/me');
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('unauthenticated');
  });

  it('401 unauthenticated with a random (invalid) token', async () => {
    const res = await app.request('/api/auth/me', {
      headers: authedHeaders('a'.repeat(64)),
    });
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('unauthenticated');
  });

  it('401 unauthenticated with a malformed cookie value', async () => {
    const res = await app.request('/api/auth/me', {
      headers: { Cookie: 'ear_session=not-a-valid-token' },
    });
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('unauthenticated');
  });

  it('200 with correct user after signup', async () => {
    const { cookie } = await defaultSignup();
    const res = await app.request('/api/auth/me', {
      headers: authedHeaders(cookie!),
    });
    const b = (await res.json()) as { user: { email: string; username: string } };
    expect(res.status).toBe(200);
    expect(b.user.email).toBe('user@example.com');
    expect(b.user.username).toBe('testuser');
  });

  it('200 with correct user after login', async () => {
    await defaultSignup();
    const { cookie } = await login(app, 'testuser', 'password123');
    const res = await app.request('/api/auth/me', {
      headers: authedHeaders(cookie!),
    });
    const b = (await res.json()) as { user: { email: string; username: string } };
    expect(res.status).toBe(200);
    expect(b.user.email).toBe('user@example.com');
    expect(b.user.username).toBe('testuser');
  });

  it('401 unauthenticated after logout', async () => {
    const { cookie } = await defaultSignup();

    await app.request('/api/auth/logout', {
      method: 'POST',
      headers: authedHeaders(cookie!),
    });

    const res = await app.request('/api/auth/me', {
      headers: authedHeaders(cookie!),
    });
    const b = (await res.json()) as { error: string };
    expect(res.status).toBe(401);
    expect(b.error).toBe('unauthenticated');
  });

  it('me returns user with no password field exposed', async () => {
    const { cookie } = await defaultSignup();
    const res = await app.request('/api/auth/me', {
      headers: authedHeaders(cookie!),
    });
    const b = (await res.json()) as Record<string, unknown>;
    expect(res.status).toBe(200);
    const user = b.user as Record<string, unknown>;
    expect(user['password']).toBeUndefined();
    expect(user['password_hash']).toBeUndefined();
    expect(user['passwordHash']).toBeUndefined();
  });

  it('concurrent sessions for the same user are independent', async () => {
    // Signup gives session A
    const { cookie: cookieA } = await defaultSignup();
    // Login gives session B
    const { cookie: cookieB } = await login(app, 'testuser', 'password123');

    // Both work
    const resA = await app.request('/api/auth/me', { headers: authedHeaders(cookieA!) });
    const resB = await app.request('/api/auth/me', { headers: authedHeaders(cookieB!) });
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    // Logout session A; session B still works
    await app.request('/api/auth/logout', { method: 'POST', headers: authedHeaders(cookieA!) });

    const resAAfter = await app.request('/api/auth/me', { headers: authedHeaders(cookieA!) });
    const resBAfter = await app.request('/api/auth/me', { headers: authedHeaders(cookieB!) });
    expect(resAAfter.status).toBe(401);
    expect(resBAfter.status).toBe(200);
  });
});
