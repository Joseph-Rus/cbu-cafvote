import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useApp } from '../context/AppContext';
import type { Location, Suggestion } from '../types';

interface SuggestionsResponse {
  locations: Location[];
  location: Location | null;
  status: string;
  suggestions: Suggestion[];
}

interface UpvoteResponse {
  upvoted: boolean;
  upvotes: number;
}

const STATUS_OPTIONS = ['all', 'open', 'approved', 'declined'] as const;

export default function SuggestionsPage() {
  const { user, mealPeriods, toast } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get('status') || 'all';
  const status = STATUS_OPTIONS.includes(statusParam as (typeof STATUS_OPTIONS)[number])
    ? statusParam
    : 'all';
  const locationSlug = searchParams.get('location') || '';

  const [locations, setLocations] = useState<Location[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [upvotingId, setUpvotingId] = useState<number | null>(null);

  const [dishName, setDishName] = useState('');
  const [locationId, setLocationId] = useState('');
  const [mealPeriod, setMealPeriod] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Bring it back - CafVote';
  }, []);

  useEffect(() => {
    if (!mealPeriod && mealPeriods.length > 0) {
      setMealPeriod(mealPeriods[0]);
    }
  }, [mealPeriod, mealPeriods]);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (status !== 'all') params.set('status', status);
    if (locationSlug) params.set('location', locationSlug);
    const query = params.toString();
    try {
      const data = await api<SuggestionsResponse>(`/api/suggestions${query ? `?${query}` : ''}`);
      setLocations(data.locations);
      setSuggestions(data.suggestions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load suggestions.');
    } finally {
      setLoading(false);
    }
  }, [status, locationSlug]);

  useEffect(() => {
    void loadSuggestions();
  }, [loadSuggestions]);

  function updateFilters(nextStatus: string, nextLocation: string) {
    const next = new URLSearchParams();
    if (nextStatus && nextStatus !== 'all') next.set('status', nextStatus);
    if (nextLocation) next.set('location', nextLocation);
    setSearchParams(next);
  }

  async function handleUpvote(suggestionId: number) {
    setUpvotingId(suggestionId);
    try {
      const res = await api<UpvoteResponse>(`/api/suggestions/${suggestionId}/upvote`, {
        method: 'POST'
      });
      setSuggestions((prev) =>
        prev.map((s) =>
          s.id === suggestionId
            ? { ...s, upvotes: res.upvotes, user_upvoted: res.upvoted }
            : s
        )
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate('/login?next=/suggestions');
        return;
      }
      toast(err instanceof ApiError ? err.message : 'Could not update upvote.', 'error');
    } finally {
      setUpvotingId(null);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await api('/api/suggestions', {
        method: 'POST',
        body: {
          dish_name: dishName,
          location_id: Number(locationId),
          meal_period: mealPeriod,
          reason
        }
      });
      const submittedName = dishName.trim();
      setDishName('');
      setLocationId('');
      setReason('');
      await loadSuggestions();
      toast(`Suggested ${submittedName}. Your upvote is already counted.`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate('/login?next=/suggestions');
        return;
      }
      setFormError(err instanceof ApiError ? err.message : 'Could not submit suggestion.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1>Bring it back</h1>
      <p className="muted">
        Miss a dish or want something new? Suggest it, and upvote the ones you&apos;d eat.
      </p>

      <div className="split">
        <section aria-busy={loading}>
          <form
            className="filters filter-row"
            onSubmit={(e) => {
              e.preventDefault();
              void loadSuggestions();
            }}
          >
            <label htmlFor="sug-status">
              Status
              <select
                id="sug-status"
                name="status"
                value={status}
                onChange={(e) => updateFilters(e.target.value, locationSlug)}
              >
                {STATUS_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value === 'all' ? 'Any status' : value[0].toUpperCase() + value.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="sug-location">
              Location
              <select
                id="sug-location"
                name="location"
                value={locationSlug}
                onChange={(e) => updateFilters(status, e.target.value)}
              >
                <option value="">All locations</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.slug}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn-secondary" disabled={loading}>
              {loading && <span className="spinner" aria-hidden="true" />}
              Filter
            </button>
          </form>

          {error && (
            <div className="flash flash-error" role="alert">
              <p>{error}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void loadSuggestions()}
              >
                Try again
              </button>
            </div>
          )}

          {loading && suggestions.length === 0 ? (
            <div className="loading-box" role="status" aria-busy="true">
              <span className="spinner" aria-hidden="true" /> Loading suggestions...
            </div>
          ) : suggestions.length === 0 ? (
            <p className="muted">No suggestions match that filter.</p>
          ) : (
            <ul className="suggestions">
              {suggestions.map((s) => {
                const isUpvoted = Boolean(s.user_upvoted);
                const isBusy = upvotingId === s.id;
                return (
                  <li key={s.id} className="card">
                    <button
                      type="button"
                      className="icon-button upvote"
                      aria-pressed={isUpvoted}
                      aria-busy={isBusy}
                      disabled={isBusy}
                      onClick={() => void handleUpvote(s.id)}
                    >
                      {isBusy ? (
                        <span className="spinner" aria-hidden="true" />
                      ) : (
                        <i
                          className={`bi bi-arrow-up-circle${isUpvoted ? '-fill' : ''}`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="sr-only">Upvotes for {s.dish_name}:</span>
                      <span>{s.upvotes}</span>
                    </button>
                    <div>
                      <h3>
                        {s.dish_name}{' '}
                        <span className={`status status-${s.status}`}>{s.status}</span>
                      </h3>
                      <p className="muted">
                        {s.location_short_name} · {s.meal_period} · from {s.author_name}
                      </p>
                      <p>{s.reason}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside>
          <h2>Suggest a dish</h2>
          {user ? (
            <form className="card form" aria-busy={submitting} onSubmit={(e) => void handleCreate(e)}>
              <label htmlFor="new-dish-name">
                Dish
                <input
                  id="new-dish-name"
                  type="text"
                  name="dish_name"
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  minLength={2}
                  maxLength={80}
                  required
                />
              </label>
              <label htmlFor="new-dish-location">
                Location
                <select
                  id="new-dish-location"
                  name="location_id"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  required
                >
                  <option value="">Pick one</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="new-dish-meal">
                Meal
                <select
                  id="new-dish-meal"
                  name="meal_period"
                  value={mealPeriod}
                  onChange={(e) => setMealPeriod(e.target.value)}
                  required
                >
                  {mealPeriods.map((period) => (
                    <option key={period} value={period}>
                      {period}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="new-dish-reason">
                Why bring it back?
                <textarea
                  id="new-dish-reason"
                  name="reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  minLength={5}
                  maxLength={300}
                  required
                />
              </label>
              {formError && (
                <p className="error" role="alert">
                  {formError}
                </p>
              )}
              <button type="submit" className="btn" disabled={submitting}>
                {submitting && <span className="spinner" aria-hidden="true" />}
                Submit
              </button>
            </form>
          ) : (
            <div className="card">
              <p>
                <Link to="/login?next=/suggestions">Sign in</Link> to suggest dishes and upvote.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
