import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, setCsrfToken } from '../api';
import { useApp } from '../context/AppContext';
import type { User } from '../types';

interface LoginResponse {
  user: User;
  csrfToken: string;
}

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  return raw;
}

export function LoginPage() {
  const { user, authReady, setUser, toast } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Sign in - CafVote';
  }, []);

  if (authReady && user) {
    return <Navigate to={nextPath} replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await api<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password }
      });
      setCsrfToken(data.csrfToken);
      setUser(data.user);
      toast(`Welcome back, ${data.user.display_name}!`, 'success');
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wrong email or password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="narrow">
      <h1>Sign in</h1>
      <form className="card form" onSubmit={(e) => void handleSubmit(e)}>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button type="submit" className="btn" disabled={submitting} aria-busy={submitting}>
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" /> Signing in...
            </>
          ) : (
            <>
              <i className="bi bi-box-arrow-in-right" aria-hidden="true" /> Sign in
            </>
          )}
        </button>
      </form>

      <p>
        New here? <Link to="/register">Create an account</Link>
      </p>

      <div className="demo-box">
        <p>
          <strong>Demo accounts</strong>
        </p>
        <p className="muted">
          Student: <code>joey@calbaptist.edu</code> / <code>student123</code>
        </p>
        <p className="muted">
          Admin: <code>admin@calbaptist.edu</code> / <code>admin123</code>
        </p>
      </div>
    </div>
  );
}
