/**
 * RecipeCard — clickable card for a saved DrillRecipe.
 *
 * Clicking "Play" calls initAudio() (satisfies R1 iOS Safari first-gesture
 * requirement) then navigates to /play/:id.
 */
import { Link, useNavigate } from 'react-router-dom';
import type { DrillRecipe } from '../types/recipe';
import type { Folder } from '../types/folder';
import { initAudio } from '../audio/synth';
import { useRecipesStore } from '../store/recipesStore';

interface RecipeCardProps {
  recipe: DrillRecipe;
  folders?: Folder[];
}

const MODE_LABEL: Record<DrillRecipe['mode'], string> = {
  major: 'Major',
  minor: 'Minor',
};

export default function RecipeCard({ recipe, folders = [] }: RecipeCardProps) {
  const navigate = useNavigate();
  const moveRecipeToFolder = useRecipesStore((s) => s.moveRecipeToFolder);

  async function handlePlay() {
    // Unlock AudioContext on this user gesture (iOS Safari R1 mitigation).
    await initAudio();
    navigate(`/play/${recipe.id}`);
  }

  function handleMove(e: React.ChangeEvent<HTMLSelectElement>) {
    const value = e.target.value;
    const next = value === '' ? null : value;
    if (next === (recipe.folderId ?? null)) return;
    void moveRecipeToFolder(recipe.id, next);
  }

  const degreeCount = recipe.allowedScaleDegrees.length;
  const customName = recipe.name?.trim();
  const keyLabel = `${recipe.tonic} ${MODE_LABEL[recipe.mode]}`;

  return (
    <div
      className="card card-hover"
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text)' }}>
          {customName || keyLabel}
        </div>
        <div className="muted tiny" style={{ marginTop: 2 }}>
          {customName ? `${keyLabel} · ` : ''}{recipe.length} notes · {degreeCount} degree{degreeCount !== 1 ? 's' : ''}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        {folders.length > 0 && (
          <select
            className="input input-sm"
            aria-label={`Move ${recipe.tonic} ${recipe.mode} recipe to folder`}
            value={recipe.folderId ?? ''}
            onChange={handleMove}
          >
            <option value="">📂 No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                📁 {f.name}
              </option>
            ))}
          </select>
        )}

        <Link
          to={`/build/${recipe.id}`}
          className="btn btn-ghost btn-sm"
          aria-label={`Edit ${recipe.tonic} ${recipe.mode} recipe`}
        >
          Edit
        </Link>

        <button
          type="button"
          className="btn btn-primary"
          aria-label={`Play ${recipe.tonic} ${recipe.mode} recipe`}
          onClick={() => void handlePlay()}
        >
          ▶ Play
        </button>
      </div>
    </div>
  );
}
