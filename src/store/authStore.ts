import { create } from 'zustand';
import * as authAPI from '../db/auth';
import type { AuthUser } from '../db/auth';

function mapErrorCode(code: string): string {
  switch (code) {
    case 'invalid_credentials': return 'Wrong email/username or password';
    case 'email_taken':         return 'That email is already registered';
    case 'username_taken':      return 'That username is taken';
    case 'invalid_invite':      return 'Invalid invite code';
    case 'signup_disabled':     return 'Signup is currently disabled';
    case 'invalid_input':       return 'Please check your inputs';
    default:                    return 'Something went wrong. Please try again.';
  }
}

interface AuthState {
  status: 'loading' | 'authed' | 'guest';
  user: AuthUser | null;

  bootstrap(): Promise<void>;
  signin(emailOrUsername: string, password: string): Promise<{ ok: true } | { ok: false; error: string }>;
  signup(input: {
    email: string;
    username: string;
    password: string;
    inviteCode: string;
  }): Promise<{ ok: true } | { ok: false; error: string; field?: string }>;
  signout(): Promise<void>;
  markUnauthenticated(): void;
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  user: null,

  bootstrap: async () => {
    try {
      const user = await authAPI.me();
      if (user) {
        set({ status: 'authed', user });
      } else {
        set({ status: 'guest', user: null });
      }
    } catch {
      set({ status: 'guest', user: null });
    }
  },

  signin: async (emailOrUsername, password) => {
    const result = await authAPI.login({ emailOrUsername, password });
    if (result.ok) {
      set({ status: 'authed', user: result.user });
      return { ok: true };
    }
    return { ok: false, error: mapErrorCode(result.error.error) };
  },

  signup: async (input) => {
    const result = await authAPI.signup(input);
    if (result.ok) {
      set({ status: 'authed', user: result.user });
      return { ok: true };
    }
    return {
      ok: false,
      error: mapErrorCode(result.error.error),
      field: result.error.field,
    };
  },

  signout: async () => {
    await authAPI.logout();
    set({ status: 'guest', user: null });
  },

  markUnauthenticated: () => {
    set({ status: 'guest', user: null });
  },
}));
