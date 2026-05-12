/**
 * HomePage — S9.1 + S9.3 (Phase 9, Task #13).
 *
 * - Lists all saved recipes via recipesStore (hydrated from IndexedDB on mount).
 * - Recipes can be organized into folders (foldersStore). Unfiled recipes are
 *   shown at the top level; folders render as collapsible groups containing
 *   their recipes. Folders and top-level recipes are interleaved by createdAt
 *   so users can keep exercises between folders.
 * - "+ New recipe" CTA → /build.
 * - "+ New folder" CTA → inline folder creation.
 * - StreakBadge (AC-6 visible from home screen).
 * - "View history" link → /history.
 * - First-recipe onboarding empty state (S9.3).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRecipesStore } from '../store/recipesStore';
import { useFoldersStore } from '../store/foldersStore';
import { useAuthStore } from '../store/authStore';
import StreakBadge from '../components/StreakBadge';
import RecipeCard from '../components/RecipeCard';
import type { DrillRecipe } from '../types/recipe';
import type { Folder } from '../types/folder';

type TopLevelItem =
  | { kind: 'recipe'; recipe: DrillRecipe; sortKey: number }
  | { kind: 'folder'; folder: Folder; sortKey: number };

export default function HomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const signout = useAuthStore((s) => s.signout);

  async function handleSignout() {
    await signout();
    navigate('/login');
  }

  const recipes = useRecipesStore((s) => s.recipes);
  const recipesLoaded = useRecipesStore((s) => s.loaded);
  const loadRecipes = useRecipesStore((s) => s.load);

  const folders = useFoldersStore((s) => s.folders);
  const foldersLoaded = useFoldersStore((s) => s.loaded);
  const loadFolders = useFoldersStore((s) => s.load);
  const createFolder = useFoldersStore((s) => s.createFolder);
  const deleteFolder = useFoldersStore((s) => s.deleteFolder);

  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());

  useEffect(() => {
    void loadRecipes();
    void loadFolders();
  }, [loadRecipes, loadFolders]);

  const topLevelItems = useMemo<TopLevelItem[]>(() => {
    const items: TopLevelItem[] = [];
    for (const r of recipes) {
      if (!r.folderId) {
        items.push({ kind: 'recipe', recipe: r, sortKey: r.createdAt });
      }
    }
    for (const f of folders) {
      items.push({ kind: 'folder', folder: f, sortKey: f.createdAt });
    }
    items.sort((a, b) => a.sortKey - b.sortKey);
    return items;
  }, [recipes, folders]);

  const recipesByFolder = useMemo(() => {
    const map = new Map<string, DrillRecipe[]>();
    for (const r of recipes) {
      if (!r.folderId) continue;
      const list = map.get(r.folderId) ?? [];
      list.push(r);
      map.set(r.folderId, list);
    }
    return map;
  }, [recipes]);

  function toggleFolder(id: string) {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCreateFolder() {
    const name = newFolderName.trim();
    if (!name) return;
    await createFolder(name);
    setNewFolderName('');
    setShowNewFolder(false);
  }

  async function handleDeleteFolder(id: string, name: string) {
    const recipeCount = recipesByFolder.get(id)?.length ?? 0;
    const msg = recipeCount === 0
      ? `Delete folder "${name}"?`
      : `Delete folder "${name}"? ${recipeCount} recipe${recipeCount !== 1 ? 's' : ''} will move back to the top level.`;
    if (!confirm(msg)) return;
    await deleteFolder(id);
  }

  const loaded = recipesLoaded && foldersLoaded;

  return (
    <div className="app-shell">
      {/* ── Header ────────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom: '0.5rem' }}>
        <h1>Ear Training</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StreakBadge />
          {user && (
            <span className="faint tiny" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>@{user.username}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => { void handleSignout(); }}
              >
                Sign out
              </button>
            </span>
          )}
        </div>
      </div>

      {/* ── Nav links ─────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
        }}
      >
        <Link to="/build" className="btn btn-primary" aria-label="New recipe">
          + New recipe
        </Link>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowNewFolder((v) => !v)}
          aria-label="New folder"
        >
          + New folder
        </button>

        <Link to="/history" className="btn btn-ghost" aria-label="View history">
          View history
        </Link>
      </div>

      {/* ── New folder inline form ───────────────────────────────── */}
      {showNewFolder && (
        <div
          className="card"
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: '1.25rem',
            alignItems: 'center',
            padding: '10px 12px',
          }}
        >
          <input
            type="text"
            className="input"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name"
            aria-label="Folder name"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreateFolder();
              if (e.key === 'Escape') {
                setShowNewFolder(false);
                setNewFolderName('');
              }
            }}
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void handleCreateFolder()}
            disabled={!newFolderName.trim()}
          >
            Create
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setShowNewFolder(false);
              setNewFolderName('');
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* ── Items list ────────────────────────────────────────────── */}
      {!loaded ? (
        <p className="muted">Loading recipes…</p>
      ) : recipes.length === 0 && folders.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-emoji" aria-hidden="true">🎵</span>
          <h2 style={{ margin: '0 0 0.5rem' }}>Welcome! Build your first recipe.</h2>
          <p className="muted" style={{ margin: '0 0 1.5rem', maxWidth: 420, marginInline: 'auto' }}>
            A recipe sets the key, mode, melody length, and which scale degrees
            you want to practise. One recipe powers all four exercise modes.
          </p>
          <Link to="/build" className="btn btn-primary btn-lg">
            Create your first recipe →
          </Link>
        </div>
      ) : (
        <ul
          style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}
          aria-label="Saved recipes and folders"
        >
          {topLevelItems.map((item) => {
            if (item.kind === 'recipe') {
              return (
                <li key={`recipe-${item.recipe.id}`}>
                  <RecipeCard recipe={item.recipe} folders={folders} />
                </li>
              );
            }
            const folder = item.folder;
            const folderRecipes = recipesByFolder.get(folder.id) ?? [];
            const collapsed = collapsedFolders.has(folder.id);
            return (
              <li key={`folder-${folder.id}`}>
                <div className="folder">
                  <div
                    className="folder-head"
                    onClick={() => toggleFolder(folder.id)}
                    role="button"
                    aria-expanded={!collapsed}
                    aria-label={`Folder ${folder.name}, ${folderRecipes.length} recipe${folderRecipes.length !== 1 ? 's' : ''}`}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleFolder(folder.id);
                      }
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="faint" style={{ fontSize: '0.8rem', width: 12 }} aria-hidden="true">
                        {collapsed ? '▶' : '▼'}
                      </span>
                      <span style={{ fontSize: '1.05rem' }} aria-hidden="true">📁</span>
                      <span style={{ fontWeight: 600 }}>{folder.name}</span>
                      <span className="faint tiny">({folderRecipes.length})</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteFolder(folder.id, folder.name);
                      }}
                      aria-label={`Delete folder ${folder.name}`}
                    >
                      Delete
                    </button>
                  </div>

                  {!collapsed && (
                    <div className="folder-body">
                      {folderRecipes.length === 0 ? (
                        <p className="faint tiny" style={{ margin: '0.25rem 0 0.5rem' }}>
                          Empty — move a recipe here using its dropdown.
                        </p>
                      ) : (
                        <ul
                          style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}
                        >
                          {folderRecipes.map((r) => (
                            <li key={r.id}>
                              <RecipeCard recipe={r} folders={folders} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
