import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function RequireAuth({ children }: { children: React.ReactNode }): JSX.Element {
  const status = useAuthStore((s) => s.status);

  if (status === 'loading') {
    return (
      <div className="app-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <p className="muted">Loading…</p>
      </div>
    );
  }

  if (status === 'guest') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
