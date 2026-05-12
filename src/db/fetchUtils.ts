/**
 * Shared fetch helper for data wrappers.
 *
 * If a response has status 401, markUnauthenticated() is called on the auth
 * store so RequireAuth redirects to /login. The error is then re-thrown so
 * the existing error-handling paths in each DAO are preserved.
 */
import { useAuthStore } from '../store/authStore';

export function handle401(res: Response): void {
  if (res.status === 401) {
    useAuthStore.getState().markUnauthenticated();
  }
}
