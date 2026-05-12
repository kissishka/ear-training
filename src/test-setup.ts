/**
 * Test setup — wires the client DAOs (which use fetch('/api/...')) into an
 * in-memory Hono server backed by an in-memory SQLite database.
 *
 * Each test starts with a fresh empty DB via the global beforeEach below.
 * A test user + session are created automatically so that all protected
 * routes succeed without additional setup in individual test files.
 */
import { beforeEach } from 'vitest';
import { Store } from '../server/db.ts';
import { createApp } from '../server/app.ts';
import { hashPassword, SESSION_COOKIE, SESSION_TTL_MS } from '../server/auth.ts';

let store: Store = new Store(':memory:');
let app: ReturnType<typeof createApp> = createApp(store);
let testSessionId = '';

function createTestSession(s: Store): string {
  const user = s.createUser({
    email: 'test@example.com',
    username: 'testuser',
    passwordHash: hashPassword('testpassword'),
  });
  const session = s.createSession(user.id, SESSION_TTL_MS);
  return session.id;
}

export function resetTestDB(): void {
  try {
    store.close();
  } catch {
    /* ignore */
  }
  store = new Store(':memory:');
  app = createApp(store);
  testSessionId = createTestSession(store);
}

export function getTestStore(): Store {
  return store;
}

export function getTestSessionId(): string {
  return testSessionId;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  let url: string;
  if (typeof input === 'string') url = input;
  else if (input instanceof URL) url = input.href;
  else url = input.url;

  const parsed = new URL(url, 'http://test.local');
  if (parsed.pathname.startsWith('/api/')) {
    // Inject the test session cookie so protected routes pass.
    const existingCookie = (init?.headers as Record<string, string> | undefined)?.['cookie'] ?? '';
    const sessionCookie = `${SESSION_COOKIE}=${testSessionId}`;
    const cookie = existingCookie
      ? `${existingCookie}; ${sessionCookie}`
      : sessionCookie;
    const headers = new Headers(init?.headers);
    headers.set('cookie', cookie);
    const req = new Request(
      `http://test.local${parsed.pathname}${parsed.search}`,
      { ...init, headers },
    );
    return app.fetch(req);
  }
  return originalFetch.call(globalThis, input as RequestInfo, init);
}) as typeof fetch;

// Initialise on module load so the very first test has a session.
testSessionId = createTestSession(store);

beforeEach(() => {
  resetTestDB();
});
