/**
 * Shared helpers for server-side auth tests.
 */
import type { Hono } from 'hono';

/**
 * Extract the ear_session token value from a Set-Cookie header.
 * Returns null if the header is absent or does not contain ear_session.
 */
export function extractSessionCookie(res: Response): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(/ear_session=([^;]+)/);
  return match ? match[1]! : null;
}

/**
 * Build a headers object that sends the session cookie.
 */
export function authedHeaders(cookie: string): Record<string, string> {
  return { Cookie: `ear_session=${cookie}` };
}

/**
 * POST to /api/auth/signup as Alice with the given invite code and return
 * the response, parsed body, and extracted session cookie.
 */
export async function signupUser(
  app: Hono,
  opts: {
    email: string;
    username: string;
    password: string;
    inviteCode: string;
  },
): Promise<{ res: Response; body: unknown; cookie: string | null }> {
  const res = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(opts),
  });
  const body = await res.json();
  const cookie = extractSessionCookie(res);
  return { res, body, cookie };
}

/**
 * Convenience: sign up alice@example.com with the invite code from env.
 */
export async function signupAlice(
  app: Hono,
  inviteCode = process.env.EAR_TRAINING_INVITE_CODE ?? 'test-invite-code',
): Promise<{ user: { id: string; email: string; username: string }; cookie: string }> {
  const { body, cookie } = await signupUser(app, {
    email: 'alice@example.com',
    username: 'alice',
    password: 'password123',
    inviteCode,
  });
  const b = body as { user: { id: string; email: string; username: string } };
  if (!cookie) throw new Error('signupAlice: no session cookie in response');
  return { user: b.user, cookie };
}

/**
 * Convenience: sign up bob@example.com with the invite code from env.
 */
export async function signupBob(
  app: Hono,
  inviteCode = process.env.EAR_TRAINING_INVITE_CODE ?? 'test-invite-code',
): Promise<{ user: { id: string; email: string; username: string }; cookie: string }> {
  const { body, cookie } = await signupUser(app, {
    email: 'bob@example.com',
    username: 'bob',
    password: 'password456',
    inviteCode,
  });
  const b = body as { user: { id: string; email: string; username: string } };
  if (!cookie) throw new Error('signupBob: no session cookie in response');
  return { user: b.user, cookie };
}

/**
 * POST to /api/auth/login and return response, body, and cookie.
 */
export async function login(
  app: Hono,
  emailOrUsername: string,
  password: string,
): Promise<{ res: Response; body: unknown; cookie: string | null }> {
  const res = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ emailOrUsername, password }),
  });
  const body = await res.json();
  const cookie = extractSessionCookie(res);
  return { res, body, cookie };
}

/**
 * Make a JSON request with an optional session cookie.
 */
export async function apiRequest(
  app: Hono,
  method: string,
  path: string,
  opts: { cookie?: string; body?: unknown } = {},
): Promise<{ res: Response; body: unknown }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.cookie) headers['Cookie'] = `ear_session=${opts.cookie}`;

  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { res, body };
}
