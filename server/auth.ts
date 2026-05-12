import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Store } from './db.ts';

export const SESSION_COOKIE = 'ear_session';

export const SESSION_TTL_MS = (() => {
  const days = Number(process.env.EAR_TRAINING_SESSION_TTL_DAYS);
  const d = Number.isFinite(days) && days > 0 ? days : 30;
  return d * 24 * 60 * 60 * 1000;
})();

export function hashPassword(plain: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(plain, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(plain, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/**
 * Constant-time invite-code compare. If the lengths differ, return false
 * without calling timingSafeEqual (which requires equal-length buffers).
 */
export function verifyInviteCode(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.byteLength !== b.byteLength) return false;
  return timingSafeEqual(a, b);
}

/**
 * Hono middleware. Requires a valid session; otherwise 401.
 * On success, attaches the resolved userId to the context via `c.set('userId', ...)`.
 */
export function requireAuth(store: Store): MiddlewareHandler {
  return async (c, next) => {
    const sessionId = getCookie(c, SESSION_COOKIE);
    if (!sessionId) {
      return c.json({ error: 'unauthenticated' }, 401);
    }
    const session = store.getSessionUser(sessionId);
    if (!session) {
      // Best-effort cleanup if the row exists but is expired.
      try {
        store.deleteSession(sessionId);
      } catch {
        /* ignore */
      }
      return c.json({ error: 'unauthenticated' }, 401);
    }
    c.set('userId', session.user.id);
    await next();
  };
}

/**
 * Helper to read userId off the context inside route handlers.
 * Routes mounted behind `requireAuth` are guaranteed to have it set.
 */
export function getUserId(c: Context): string {
  const v = c.get('userId') as string | undefined;
  if (!v) {
    throw new Error('userId not set on context — requireAuth middleware missing?');
  }
  return v;
}
