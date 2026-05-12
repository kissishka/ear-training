import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/;

function validateClient(
  email: string,
  username: string,
  password: string,
): { field: string; message: string } | null {
  if (!EMAIL_RE.test(email)) return { field: 'email', message: 'Enter a valid email address.' };
  if (!USERNAME_RE.test(username)) return { field: 'username', message: 'Username must be 3–32 characters (letters, numbers, underscores).' };
  if (password.length < 8) return { field: 'password', message: 'Password must be at least 8 characters.' };
  return null;
}

export default function SignupPage() {
  const signup = useAuthStore((s) => s.signup);
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signupDisabled, setSignupDisabled] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorField(null);

    const clientErr = validateClient(email, username, password);
    if (clientErr) {
      setError(clientErr.message);
      setErrorField(clientErr.field);
      return;
    }

    setSubmitting(true);
    try {
      const result = await signup({ email, username, password, inviteCode });
      if (result.ok) {
        navigate('/');
      } else {
        if (result.error === 'Signup is currently disabled') {
          setSignupDisabled(true);
          return;
        }
        setError(result.error);
        setErrorField(result.field ?? null);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (signupDisabled) {
    return (
      <div className="app-shell-narrow">
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <h1>Sign up</h1>
        </div>
        <div className="card" style={{ padding: '1.5rem', textAlign: 'center' }}>
          <p className="muted">Signup is currently disabled. Contact the administrator.</p>
          <p style={{ marginTop: '1rem', fontSize: '0.875rem' }}>
            <Link to="/login">Sign in instead</Link>
          </p>
        </div>
      </div>
    );
  }

  function fieldError(field: string): string | undefined {
    return errorField === field && error ? error : undefined;
  }

  return (
    <div className="app-shell-narrow">
      <div className="page-header" style={{ marginBottom: '1.5rem' }}>
        <h1>Create account</h1>
      </div>

      <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {error && !errorField && (
          <div role="alert" className="alert-error">
            {error}
          </div>
        )}

        <form onSubmit={(e) => { void handleSubmit(e); }} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <label className="field">
            Email
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              disabled={submitting}
              aria-invalid={errorField === 'email' ? 'true' : undefined}
            />
            {fieldError('email') && (
              <span role="alert" style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>
                {fieldError('email')}
              </span>
            )}
          </label>

          <label className="field">
            Username
            <input
              type="text"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              disabled={submitting}
              aria-invalid={errorField === 'username' ? 'true' : undefined}
            />
            {fieldError('username') && (
              <span role="alert" style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>
                {fieldError('username')}
              </span>
            )}
          </label>

          <label className="field">
            Password
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              disabled={submitting}
              aria-invalid={errorField === 'password' ? 'true' : undefined}
            />
            {fieldError('password') && (
              <span role="alert" style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>
                {fieldError('password')}
              </span>
            )}
          </label>

          <label className="field">
            Invite code
            <input
              type="text"
              className="input"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              required
              disabled={submitting}
              aria-invalid={errorField === 'inviteCode' ? 'true' : undefined}
            />
            {fieldError('inviteCode') && (
              <span role="alert" style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>
                {fieldError('inviteCode')}
              </span>
            )}
          </label>

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
          >
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="muted" style={{ textAlign: 'center', fontSize: '0.875rem' }}>
          Already have an account?{' '}
          <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
