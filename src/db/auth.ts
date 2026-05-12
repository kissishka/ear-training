export interface AuthUser {
  id: string;
  username: string;
  email: string;
}

export interface AuthError {
  error: string;
  field?: string;
}

export async function signup(input: {
  email: string;
  username: string;
  password: string;
  inviteCode: string;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: AuthError; status: number }> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
    credentials: 'include',
  });
  if (res.ok) {
    const data = await res.json() as { user: AuthUser };
    return { ok: true, user: data.user };
  }
  const error = await res.json() as AuthError;
  return { ok: false, error, status: res.status };
}

export async function login(input: {
  emailOrUsername: string;
  password: string;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: AuthError; status: number }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
    credentials: 'include',
  });
  if (res.ok) {
    const data = await res.json() as { user: AuthUser };
    return { ok: true, user: data.user };
  }
  const error = await res.json() as AuthError;
  return { ok: false, error, status: res.status };
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function me(): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/me', {
    credentials: 'include',
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`me() failed: ${res.status}`);
  const data = await res.json() as { user: AuthUser };
  return data.user;
}
