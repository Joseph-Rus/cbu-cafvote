import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, setCsrfToken } from '../api';
import { useApp } from '../context/AppContext';
import type { User } from '../types';

interface RegisterResponse {
  user: User;
  csrfToken: string;
}

export function RegisterPage() {
  const { user, authReady, setUser, toast } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Create account - CafVote';
  }, []);

  if (authReady && user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await api<RegisterResponse>('/api/auth/register', {
        method: 'POST',
        body: {
          display_name: displayName.trim(),
          email: email.trim(),
          password,
          confirm_password: confirmPassword
        }
      });
      setCsrfToken(data.csrfToken);
      setUser(data.user);
      toast(`Welcome to CafVote, ${data.user.display_name}!`, 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="narrow">
      <h1>Create account</h1>
      <form className="card form" onSubmit={(e) => void handleSubmit(e)}>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <label>
          Display name
          <input
            type="text"
            name="display_name"
            autoComplete="name"
            minLength={2}
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </label>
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
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <label>
          Confirm password
          <input
            type="password"
            name="confirm_password"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </label>
        <button type="submit" className="btn" disabled={submitting} aria-busy={submitting}>
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" /> Creating account...
            </>
          ) : (
            'Create account'
          )}
        </button>
      </form>
      <p>
        Already have one? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
