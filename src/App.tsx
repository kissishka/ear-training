import { useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import RequireAuth from './components/RequireAuth';
import HomePage from './routes/HomePage';
import BuilderPage from './routes/BuilderPage';
import SessionPage from './routes/SessionPage';
import HistoryPage from './routes/HistoryPage';
import NotFoundPage from './routes/NotFoundPage';
import DevWidgetsPage from './routes/DevWidgetsPage';
import LoginPage from './routes/LoginPage';
import SignupPage from './routes/SignupPage';

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        {/* Dev-only widget demo — no auth required */}
        {import.meta.env.DEV && (
          <Route path="/dev/widgets" element={<DevWidgetsPage />} />
        )}

        {/* Protected routes */}
        <Route path="/" element={<RequireAuth><HomePage /></RequireAuth>} />
        <Route path="/build" element={<RequireAuth><BuilderPage /></RequireAuth>} />
        <Route path="/build/:id" element={<RequireAuth><BuilderPage /></RequireAuth>} />
        <Route path="/play/:recipeId" element={<RequireAuth><SessionPage /></RequireAuth>} />
        <Route path="/history" element={<RequireAuth><HistoryPage /></RequireAuth>} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
