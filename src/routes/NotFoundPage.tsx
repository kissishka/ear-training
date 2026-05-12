/**
 * NotFoundPage — S9.4 (Critic Required Change G).
 *
 * Rendered in two scenarios:
 *   1. The catch-all `*` route — unknown URL (generic 404).
 *   2. SessionPage renders it directly when a recipe id does not exist in the
 *      store, passing notFoundType="recipe" to show the recipe-specific CTA.
 */
import { Link } from 'react-router-dom';

export interface NotFoundPageProps {
  /** Defaults to 'page' (generic 404 message). Pass 'recipe' from SessionPage. */
  notFoundType?: 'recipe' | 'page';
}

export default function NotFoundPage({ notFoundType = 'page' }: NotFoundPageProps) {
  const isRecipe = notFoundType === 'recipe';

  return (
    <main
      aria-label="Not found"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '70vh',
        padding: '2rem 1rem',
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: '3.5rem', marginBottom: '0.5rem' }} aria-hidden="true">
        {isRecipe ? '🎼' : '🧭'}
      </div>
      <h1 style={{ fontSize: '1.6rem', marginBottom: '0.5rem' }}>
        {isRecipe ? 'Recipe not found' : 'Page not found'}
      </h1>

      <p className="muted" style={{ marginBottom: '1.75rem', maxWidth: 360 }}>
        {isRecipe
          ? 'This recipe does not exist or may have been deleted.'
          : "The page you're looking for doesn't exist."}
      </p>

      <Link to="/" className="btn btn-primary btn-lg" aria-label="Back to home">
        ← Back to home
      </Link>
    </main>
  );
}
