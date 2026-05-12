import type { DrillRecipe } from '../types/recipe';
import { handle401 } from './fetchUtils';

export async function list(): Promise<DrillRecipe[]> {
  const res = await fetch('/api/recipes', { credentials: 'include' });
  if (!res.ok) { handle401(res); throw new Error(`list recipes failed: ${res.status}`); }
  return res.json();
}

export async function get(id: string): Promise<DrillRecipe | undefined> {
  const res = await fetch(`/api/recipes/${encodeURIComponent(id)}`, { credentials: 'include' });
  if (res.status === 404) return undefined;
  if (!res.ok) { handle401(res); throw new Error(`get recipe failed: ${res.status}`); }
  return res.json();
}

export async function save(recipe: DrillRecipe): Promise<void> {
  const res = await fetch(`/api/recipes/${encodeURIComponent(recipe.id)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(recipe),
    credentials: 'include',
  });
  if (!res.ok) { handle401(res); throw new Error(`save recipe failed: ${res.status}`); }
}

export async function del(id: string): Promise<void> {
  const res = await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) { handle401(res); throw new Error(`delete recipe failed: ${res.status}`); }
}
