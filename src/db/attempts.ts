import type { Attempt } from '../types/attempt';
import { handle401 } from './fetchUtils';

export async function append(attempt: Attempt): Promise<void> {
  const res = await fetch('/api/attempts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(attempt),
    credentials: 'include',
  });
  if (!res.ok) {
    handle401(res);
    const body = await res.text().catch(() => '');
    throw new Error(`append attempt failed: ${res.status} ${body}`);
  }
}

export async function listRecent(limit: number): Promise<Attempt[]> {
  const res = await fetch(`/api/attempts/recent?n=${limit}`, { credentials: 'include' });
  if (!res.ok) { handle401(res); throw new Error(`listRecent failed: ${res.status}`); }
  return res.json();
}

export async function listByRecipe(recipeId: string): Promise<Attempt[]> {
  const res = await fetch(
    `/api/attempts/by-recipe/${encodeURIComponent(recipeId)}`,
    { credentials: 'include' },
  );
  if (!res.ok) { handle401(res); throw new Error(`listByRecipe failed: ${res.status}`); }
  return res.json();
}
