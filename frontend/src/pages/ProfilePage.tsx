import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import type { User } from '../types';

interface ProfileResponse {
  user?: User;
}

export function ProfilePage() {
  const { user, authReady, dietaryTags, setUser, refreshMe, toast } = useApp();

  const [displayName, setDisplayName] = useState('');
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>([]);
  const [applyPrefsDefault, setApplyPrefsDefault] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  useEffect(() => {
    document.title = 'Profile - CafVote';
  }, []);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.display_name);
    setDietaryPrefs(user.dietary_prefs);
    setApplyPrefsDefault(Boolean(user.apply_prefs_default));
  }, [user]);

  if (authReady && !user) {
    return <Navigate to="/login?next=/profile" replace />;
  }

  if (!authReady || !user) {
    return (
      <div className="loading-box" role="status" aria-busy="true">
        <span className="spinner" aria-hidden="true" />
        <span>Loading profile...</span>
      </div>
    );
  }

  function togglePref(tag: string) {
    setDietaryPrefs((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }

  async function handleProfileSubmit(event: FormEvent) {
    event.preventDefault();
    if (profileBusy) return;
    setProfileError(null);

    if (displayName.trim().length < 2) {
      setProfileError('Display name must be at least 2 characters.');
      return;
    }

    setProfileBusy(true);
    try {
      const data = await api<ProfileResponse>('/api/profile', {
        method: 'PATCH',
        body: {
          display_name: displayName.trim(),
          dietary_prefs: dietaryPrefs,
          apply_prefs_default: applyPrefsDefault
        }
      });
      if (data.user) {
        setUser(data.user);
      } else {
        await refreshMe();
      }
      toast('Profile saved.', 'success');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (passwordBusy) return;
    setPasswordError(null);

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords don't match.");
      return;
    }

    setPasswordBusy(true);
    try {
      await api('/api/profile/password', {
        method: 'PATCH',
        body: {
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword
        }
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Password updated.', 'success');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <>
      <h1>Profile</h1>
      <p className="muted">
        {user.email}
        {user.role === 'admin' ? ' · Dining staff' : ''}
      </p>

      <div className="split even">
        <form className="card form" onSubmit={(e) => void handleProfileSubmit(e)}>
          <h2>Your info</h2>
          {profileError && (
            <p className="error" role="alert">
              {profileError}
            </p>
          )}
          <label>
            Display name
            <input
              type="text"
              name="display_name"
              minLength={2}
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </label>
          <fieldset>
            <legend>Dietary preferences</legend>
            {dietaryTags.map((tag) => (
              <label key={tag} className="check">
                <input
                  type="checkbox"
                  checked={dietaryPrefs.includes(tag)}
                  onChange={() => togglePref(tag)}
                />
                {tag}
              </label>
            ))}
          </fieldset>
          <label className="check">
            <input
              type="checkbox"
              checked={applyPrefsDefault}
              onChange={(e) => setApplyPrefsDefault(e.target.checked)}
            />
            Apply my dietary preferences on the menu by default
          </label>
          <button type="submit" className="btn" disabled={profileBusy} aria-busy={profileBusy}>
            {profileBusy ? (
              <>
                <span className="spinner" aria-hidden="true" /> Saving...
              </>
            ) : (
              'Save'
            )}
          </button>
        </form>

        <form className="card form" onSubmit={(e) => void handlePasswordSubmit(e)}>
          <h2>Change password</h2>
          {passwordError && (
            <p className="error" role="alert">
              {passwordError}
            </p>
          )}
          <label>
            Current password
            <input
              type="password"
              name="current_password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </label>
          <label>
            New password
            <input
              type="password"
              name="new_password"
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </label>
          <label>
            Confirm new password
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
          <button type="submit" className="btn" disabled={passwordBusy} aria-busy={passwordBusy}>
            {passwordBusy ? (
              <>
                <span className="spinner" aria-hidden="true" /> Updating...
              </>
            ) : (
              'Update password'
            )}
          </button>
        </form>
      </div>
    </>
  );
}
