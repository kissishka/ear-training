import type { Folder } from '../types/folder';
import { handle401 } from './fetchUtils';

export async function list(): Promise<Folder[]> {
  const res = await fetch('/api/folders', { credentials: 'include' });
  if (!res.ok) { handle401(res); throw new Error(`list folders failed: ${res.status}`); }
  return res.json();
}

export async function get(id: string): Promise<Folder | undefined> {
  const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, { credentials: 'include' });
  if (res.status === 404) return undefined;
  if (!res.ok) { handle401(res); throw new Error(`get folder failed: ${res.status}`); }
  return res.json();
}

export async function save(folder: Folder): Promise<void> {
  const res = await fetch(`/api/folders/${encodeURIComponent(folder.id)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(folder),
    credentials: 'include',
  });
  if (!res.ok) { handle401(res); throw new Error(`save folder failed: ${res.status}`); }
}

export async function del(id: string): Promise<void> {
  const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) { handle401(res); throw new Error(`delete folder failed: ${res.status}`); }
}
