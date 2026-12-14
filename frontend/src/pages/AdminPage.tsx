import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { Stars } from '../components/Stars';
import { useApp } from '../context/AppContext';
import type { Dish, Location, LocationStat, Poll, Review, Suggestion } from '../types';

type AdminTab = 'dishes' | 'polls' | 'moderation' | 'analytics';

const ADMIN_TABS: readonly AdminTab[] = ['dishes', 'polls', 'moderation', 'analytics'];
const SUGGESTION_STATUSES: readonly Suggestion['status'][] = ['open', 'approved', 'declined'];

interface AdminResponse {
  locations: Location[];
  dishes: Dish[];
  polls: Poll[];
  suggestions: Suggestion[];
  reviews: Review[];
  flaggedCount?: number;
  byLocation: LocationStat[];
}

export default function AdminPage() {
  const { user, authReady, dietaryTags, mealPeriods, toast, confirmAction } = useApp();
  const [searchParams] = useSearchParams();

  const rawTab = searchParams.get('tab') || 'dishes';
  const tab: AdminTab = ADMIN_TABS.includes(rawTab as AdminTab) ? (rawTab as AdminTab) : 'dishes';

  const [data, setData] = useState<AdminResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const dishFormRef = useRef<HTMLFormElement | null>(null);
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishLocationId, setDishLocationId] = useState('');
  const [dishStation, setDishStation] = useState('');
  const [dishMealPeriod, setDishMealPeriod] = useState('');
  const [dishDescription, setDishDescription] = useState('');
  const [dishDietary, setDishDietary] = useState<string[]>([]);
  const [dishAllergens, setDishAllergens] = useState('');
  const [dishActive, setDishActive] = useState(true);
  const [dishSubmitting, setDishSubmitting] = useState(false);
  const [dishError, setDishError] = useState<string | null>(null);

  const [pollTitle, setPollTitle] = useState('');
  const [pollLocationId, setPollLocationId] = useState('');
  const [pollDescription, setPollDescription] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');
  const [pollSubmitting, setPollSubmitting] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Admin - CafVote';
  }, []);

  useEffect(() => {
    if (!dishMealPeriod && mealPeriods.length > 0) {
      setDishMealPeriod(mealPeriods[0]);
    }
  }, [dishMealPeriod, mealPeriods]);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<AdminResponse>('/api/admin');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user?.role === 'admin') {
      void loadAdmin();
    }
  }, [authReady, user, loadAdmin]);

  if (!authReady) {
    return (
      <div className="loading-box" role="status" aria-busy="true">
        <span className="spinner" aria-hidden="true" /> Loading...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?next=/admin" replace />;
  }

  if (user.role !== 'admin') {
    return (
      <div className="narrow">
        <h1>403 Access Denied</h1>
        <p>You need an admin account to view this page.</p>
        <p>
          <Link to="/" className="btn">
            Back to the menu
          </Link>
        </p>
      </div>
    );
  }

  function resetDishForm() {
    setEditingDish(null);
    setDishName('');
    setDishLocationId('');
    setDishStation('');
    setDishMealPeriod(mealPeriods[0] || '');
    setDishDescription('');
    setDishDietary([]);
    setDishAllergens('');
    setDishActive(true);
    setDishError(null);
  }

  function startEditDish(dish: Dish) {
    setEditingDish(dish);
    setDishName(dish.name);
    setDishLocationId(String(dish.location_id));
    setDishStation(dish.station);
    setDishMealPeriod(dish.meal_period);
    setDishDescription(dish.description);
    setDishDietary(dish.dietary_tags);
    setDishAllergens(dish.allergens.join(', '));
    setDishActive(dish.is_active);
    setDishError(null);
    dishFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleDietaryTag(tag: string) {
    setDishDietary((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }

  async function handleSaveDish(e: FormEvent) {
    e.preventDefault();
    setDishSubmitting(true);
    setDishError(null);

    const payload = {
      name: dishName,
      location_id: Number(dishLocationId),
      station: dishStation,
      meal_period: dishMealPeriod,
      description: dishDescription,
      dietary_tags: dishDietary,
      allergens: dishAllergens,
      is_active: dishActive
    };

    try {
      if (editingDish) {
        await api(`/api/admin/dishes/${editingDish.id}`, {
          method: 'PATCH',
          body: payload
        });
        toast(`Updated ${dishName.trim()}.`, 'success');
      } else {
        await api('/api/admin/dishes', {
          method: 'POST',
          body: payload
        });
        toast(`Added ${dishName.trim()} to the menu.`, 'success');
      }
      resetDishForm();
      await loadAdmin();
    } catch (err) {
      setDishError(err instanceof ApiError ? err.message : 'Could not save dish.');
    } finally {
      setDishSubmitting(false);
    }
  }

  async function handleToggleDish(dish: Dish) {
    const key = `dish-toggle-${dish.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/dishes/${dish.id}/toggle`, {
        method: 'POST'
      });
      toast(
        dish.is_active
          ? `${dish.name} is now off the menu.`
          : `${dish.name} is back on the menu.`,
        'success'
      );
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update dish status.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteDish(dish: Dish) {
    const confirmed = await confirmAction(
      `Delete ${dish.name} and all of its votes and reviews?`
    );
    if (!confirmed) return;

    const key = `dish-delete-${dish.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/dishes/${dish.id}`, {
        method: 'DELETE'
      });
      if (editingDish?.id === dish.id) {
        resetDishForm();
      }
      toast(`Deleted ${dish.name}.`, 'success');
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete dish.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreatePoll(e: FormEvent) {
    e.preventDefault();
    setPollSubmitting(true);
    setPollError(null);
    try {
      await api('/api/admin/polls', {
        method: 'POST',
        body: {
          title: pollTitle,
          location_id: pollLocationId ? Number(pollLocationId) : '',
          description: pollDescription,
          options_text: pollOptionsText
        }
      });
      const createdTitle = pollTitle.trim();
      setPollTitle('');
      setPollLocationId('');
      setPollDescription('');
      setPollOptionsText('');
      toast(`Created the poll "${createdTitle}".`, 'success');
      await loadAdmin();
    } catch (err) {
      setPollError(err instanceof ApiError ? err.message : 'Could not create poll.');
    } finally {
      setPollSubmitting(false);
    }
  }

  async function handleTogglePoll(poll: Poll) {
    const key = `poll-toggle-${poll.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/polls/${poll.id}/toggle`, {
        method: 'POST'
      });
      toast(
        poll.is_open ? `Closed "${poll.title}".` : `Reopened "${poll.title}".`,
        'success'
      );
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update poll.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeletePoll(poll: Poll) {
    const confirmed = await confirmAction(`Delete the poll "${poll.title}"?`);
    if (!confirmed) return;

    const key = `poll-delete-${poll.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/polls/${poll.id}`, {
        method: 'DELETE'
      });
      toast(`Deleted "${poll.title}".`, 'success');
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete poll.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSuggestionStatus(suggestion: Suggestion, nextStatus: Suggestion['status']) {
    const key = `sug-status-${suggestion.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/suggestions/${suggestion.id}`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });
      toast(`Marked ${suggestion.dish_name} as ${nextStatus}.`, 'success');
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update suggestion status.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteSuggestion(suggestion: Suggestion) {
    const confirmed = await confirmAction(
      `Delete the suggestion for ${suggestion.dish_name}?`
    );
    if (!confirmed) return;

    const key = `sug-delete-${suggestion.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/suggestions/${suggestion.id}`, {
        method: 'DELETE'
      });
      toast(`Deleted the suggestion for ${suggestion.dish_name}.`, 'success');
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete suggestion.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnflagReview(review: Review) {
    const key = `rev-unflag-${review.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/reviews/${review.id}/unflag`, {
        method: 'POST'
      });
      toast('Flag cleared.', 'success');
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not clear flag.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteReview(review: Review) {
    const confirmed = await confirmAction(`Delete this review by ${review.author_name}?`);
    if (!confirmed) return;

    const key = `rev-delete-${review.id}`;
    setBusyKey(key);
    try {
      await api(`/api/admin/reviews/${review.id}`, {
        method: 'DELETE'
      });
      toast('Review removed.', 'success');
      await loadAdmin();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete review.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  const flaggedCount =
    data?.flaggedCount ?? data?.reviews.filter((r) => Boolean(r.flagged)).length ?? 0;

  return (
    <div>
      <div className="section-head">
        <h1>Admin</h1>
        <a href="/api/admin/export.csv" className="btn btn-secondary">
          <i className="bi bi-download" aria-hidden="true" /> Export CSV
        </a>
      </div>

      <nav className="tabs" aria-label="Admin sections">
        <Link to="/admin?tab=dishes" aria-current={tab === 'dishes' ? 'page' : undefined}>
          Dishes
        </Link>
        <Link to="/admin?tab=polls" aria-current={tab === 'polls' ? 'page' : undefined}>
          Dish battles
        </Link>
        <Link
          to="/admin?tab=moderation"
          aria-current={tab === 'moderation' ? 'page' : undefined}
        >
          Moderation
          {flaggedCount > 0 && (
            <>
              {' '}
              <span className="count">
                {flaggedCount}
                <span className="sr-only"> flagged</span>
              </span>
            </>
          )}
        </Link>
        <Link
          to="/admin?tab=analytics"
          aria-current={tab === 'analytics' ? 'page' : undefined}
        >
          Analytics
        </Link>
      </nav>

      {error && (
        <div className="flash flash-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadAdmin()}>
            Try again
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="loading-box" role="status" aria-busy="true">
          <span className="spinner" aria-hidden="true" /> Loading admin dashboard...
        </div>
      ) : data ? (
        <>
          {tab === 'dishes' && (
            <>
              <form
                ref={dishFormRef}
                className="card form"
                aria-busy={dishSubmitting}
                onSubmit={(e) => void handleSaveDish(e)}
              >
                <h2>{editingDish ? `Edit ${editingDish.name}` : 'Add a dish'}</h2>
                <div className="filter-row">
                  <label className="grow" htmlFor="dish-name">
                    Name
                    <input
                      id="dish-name"
                      type="text"
                      name="name"
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      minLength={2}
                      maxLength={100}
                      required
                    />
                  </label>
                  <label htmlFor="dish-location">
                    Location
                    <select
                      id="dish-location"
                      name="location_id"
                      value={dishLocationId}
                      onChange={(e) => setDishLocationId(e.target.value)}
                      required
                    >
                      <option value="">Pick one</option>
                      {data.locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="filter-row">
                  <label className="grow" htmlFor="dish-station">
                    Station
                    <input
                      id="dish-station"
                      type="text"
                      name="station"
                      value={dishStation}
                      onChange={(e) => setDishStation(e.target.value)}
                      minLength={2}
                      maxLength={60}
                      required
                    />
                  </label>
                  <label htmlFor="dish-meal">
                    Meal
                    <select
                      id="dish-meal"
                      name="meal_period"
                      value={dishMealPeriod}
                      onChange={(e) => setDishMealPeriod(e.target.value)}
                      required
                    >
                      {mealPeriods.map((period) => (
                        <option key={period} value={period}>
                          {period}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label htmlFor="dish-description">
                  Description
                  <textarea
                    id="dish-description"
                    name="description"
                    rows={2}
                    maxLength={300}
                    value={dishDescription}
                    onChange={(e) => setDishDescription(e.target.value)}
                  />
                </label>
                <fieldset>
                  <legend>Dietary tags</legend>
                  {dietaryTags.map((tag) => (
                    <label key={tag} className="check">
                      <input
                        type="checkbox"
                        name="dietary_tags"
                        value={tag}
                        checked={dishDietary.includes(tag)}
                        onChange={() => toggleDietaryTag(tag)}
                      />
                      {tag}
                    </label>
                  ))}
                </fieldset>
                <label htmlFor="dish-allergens">
                  Allergens (comma separated)
                  <input
                    id="dish-allergens"
                    type="text"
                    name="allergens"
                    value={dishAllergens}
                    onChange={(e) => setDishAllergens(e.target.value)}
                    placeholder="Wheat, Dairy, Eggs"
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    name="is_active"
                    checked={dishActive}
                    onChange={(e) => setDishActive(e.target.checked)}
                  />
                  On the menu
                </label>
                {dishError && (
                  <p className="error" role="alert">
                    {dishError}
                  </p>
                )}
                <div className="filter-row">
                  <button type="submit" className="btn" disabled={dishSubmitting}>
                    {dishSubmitting && <span className="spinner" aria-hidden="true" />}
                    {editingDish ? 'Save changes' : 'Add dish'}
                  </button>
                  {editingDish && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={resetDishForm}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <h2>All dishes ({data.dishes.length})</h2>
              {data.dishes.length === 0 ? (
                <p className="muted">No dishes yet. Add one above to get started.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Dish</th>
                        <th scope="col">Location</th>
                        <th scope="col">Meal</th>
                        <th scope="col">Status</th>
                        <th scope="col">Net / rating</th>
                        <th scope="col">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.dishes.map((dish) => {
                        const toggling = busyKey === `dish-toggle-${dish.id}`;
                        const deleting = busyKey === `dish-delete-${dish.id}`;
                        return (
                          <tr key={dish.id}>
                            <td>
                              <Link to={`/dishes/${dish.id}`}>{dish.name}</Link>
                            </td>
                            <td>
                              {dish.location_short_name} · {dish.station}
                            </td>
                            <td>{dish.meal_period}</td>
                            <td>{dish.is_active ? 'On menu' : 'Off menu'}</td>
                            <td className="nowrap">
                              {dish.net_votes > 0 ? '+' : ''}
                              {dish.net_votes}
                              {dish.avg_rating !== null && (
                                <>
                                  {' · '}
                                  <i className="bi bi-star-fill" aria-hidden="true" />{' '}
                                  {dish.avg_rating.toFixed(1)}
                                </>
                              )}
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="link-button"
                                  aria-busy={toggling}
                                  disabled={toggling || deleting}
                                  onClick={() => void handleToggleDish(dish)}
                                >
                                  {dish.is_active ? 'Take off menu' : 'Put on menu'}
                                </button>
                                <button
                                  type="button"
                                  className="link-button"
                                  disabled={toggling || deleting}
                                  onClick={() => startEditDish(dish)}
                                >
                                  <i className="bi bi-pencil" aria-hidden="true" /> Edit
                                </button>
                                <button
                                  type="button"
                                  className="link-button danger"
                                  aria-busy={deleting}
                                  disabled={toggling || deleting}
                                  onClick={() => void handleDeleteDish(dish)}
                                >
                                  <i className="bi bi-trash" aria-hidden="true" /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === 'polls' && (
            <>
              <form
                className="card form"
                aria-busy={pollSubmitting}
                onSubmit={(e) => void handleCreatePoll(e)}
              >
                <h2>New dish battle</h2>
                <div className="filter-row">
                  <label className="grow" htmlFor="poll-title">
                    Title
                    <input
                      id="poll-title"
                      type="text"
                      name="title"
                      value={pollTitle}
                      onChange={(e) => setPollTitle(e.target.value)}
                      minLength={3}
                      maxLength={120}
                      required
                    />
                  </label>
                  <label htmlFor="poll-location">
                    Location
                    <select
                      id="poll-location"
                      name="location_id"
                      value={pollLocationId}
                      onChange={(e) => setPollLocationId(e.target.value)}
                    >
                      <option value="">All campus</option>
                      {data.locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label htmlFor="poll-description">
                  Description
                  <textarea
                    id="poll-description"
                    name="description"
                    rows={2}
                    maxLength={300}
                    value={pollDescription}
                    onChange={(e) => setPollDescription(e.target.value)}
                  />
                </label>
                <label htmlFor="poll-options">
                  Options, one per line (2 to 5)
                  <textarea
                    id="poll-options"
                    name="options_text"
                    rows={4}
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    required
                  />
                </label>
                {pollError && (
                  <p className="error" role="alert">
                    {pollError}
                  </p>
                )}
                <div>
                  <button type="submit" className="btn" disabled={pollSubmitting}>
                    {pollSubmitting && <span className="spinner" aria-hidden="true" />}
                    Create poll
                  </button>
                </div>
              </form>

              <h2>All polls ({data.polls.length})</h2>
              {data.polls.length === 0 ? (
                <p className="muted">No polls yet.</p>
              ) : (
                <div className="cards">
                  {data.polls.map((poll) => {
                    const toggling = busyKey === `poll-toggle-${poll.id}`;
                    const deleting = busyKey === `poll-delete-${poll.id}`;
                    const topVotes =
                      poll.options.length > 0
                        ? Math.max(...poll.options.map((o) => o.votes))
                        : 0;
                    return (
                      <article key={poll.id} className="card">
                        <h3>{poll.title}</h3>
                        <p className="muted">
                          {poll.location_short_name || 'All campus'} ·{' '}
                          {poll.is_open ? 'Open' : 'Closed'} · {poll.total_votes}{' '}
                          {poll.total_votes === 1 ? 'vote' : 'votes'}
                        </p>
                        {poll.description && <p>{poll.description}</p>}
                        <ul className="results">
                          {poll.options.map((opt) => (
                            <li key={opt.id}>
                              <div className="result-label">
                                <span>
                                  {opt.label}
                                  {!poll.is_open && topVotes > 0 && opt.votes === topVotes && (
                                    <>
                                      {' '}
                                      <i className="bi bi-trophy-fill" aria-hidden="true" />
                                      <span className="sr-only">(winner)</span>
                                    </>
                                  )}
                                </span>
                                <span className="muted">
                                  {opt.pct}% ({opt.votes})
                                </span>
                              </div>
                              <progress max={100} value={opt.pct} aria-hidden="true" />
                            </li>
                          ))}
                        </ul>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="link-button"
                            aria-busy={toggling}
                            disabled={toggling || deleting}
                            onClick={() => void handleTogglePoll(poll)}
                          >
                            {poll.is_open ? 'Close poll' : 'Reopen poll'}
                          </button>
                          <button
                            type="button"
                            className="link-button danger"
                            aria-busy={deleting}
                            disabled={toggling || deleting}
                            onClick={() => void handleDeletePoll(poll)}
                          >
                            <i className="bi bi-trash" aria-hidden="true" /> Delete
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'moderation' && (
            <>
              <h2>Suggestions ({data.suggestions.length})</h2>
              {data.suggestions.length === 0 ? (
                <p className="muted">No suggestions yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Dish</th>
                        <th scope="col">Location</th>
                        <th scope="col">Upvotes</th>
                        <th scope="col">Status</th>
                        <th scope="col">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.suggestions.map((s) => {
                        const updating = busyKey === `sug-status-${s.id}`;
                        const deleting = busyKey === `sug-delete-${s.id}`;
                        return (
                          <tr key={s.id}>
                            <td>
                              <strong>{s.dish_name}</strong>
                              <div className="muted">{s.reason}</div>
                              <div className="muted">
                                From {s.author_name} · {s.meal_period}
                              </div>
                            </td>
                            <td>{s.location_short_name}</td>
                            <td>{s.upvotes}</td>
                            <td>
                              <label className="sr-only" htmlFor={`status-${s.id}`}>
                                Status for {s.dish_name}
                              </label>
                              <select
                                id={`status-${s.id}`}
                                value={s.status}
                                aria-busy={updating}
                                disabled={updating || deleting}
                                onChange={(e) =>
                                  void handleSuggestionStatus(
                                    s,
                                    e.target.value as Suggestion['status']
                                  )
                                }
                              >
                                {SUGGESTION_STATUSES.map((value) => (
                                  <option key={value} value={value}>
                                    {value}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="link-button danger"
                                aria-busy={deleting}
                                disabled={updating || deleting}
                                onClick={() => void handleDeleteSuggestion(s)}
                              >
                                <i className="bi bi-trash" aria-hidden="true" /> Delete
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <h2>Reviews ({data.reviews.length})</h2>
              {data.reviews.length === 0 ? (
                <p className="muted">No reviews yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Dish</th>
                        <th scope="col">Student</th>
                        <th scope="col">Review</th>
                        <th scope="col">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.reviews.map((r) => {
                        const isFlagged = Boolean(r.flagged);
                        const unflagging = busyKey === `rev-unflag-${r.id}`;
                        const deleting = busyKey === `rev-delete-${r.id}`;
                        return (
                          <tr key={r.id} className={isFlagged ? 'flagged' : undefined}>
                            <td>
                              <Link to={`/dishes/${r.dish_id}`}>
                                {r.dish_name || `Dish #${r.dish_id}`}
                              </Link>
                              {r.location_short_name && (
                                <div className="muted">{r.location_short_name}</div>
                              )}
                            </td>
                            <td>{r.author_name}</td>
                            <td>
                              {isFlagged && (
                                <strong className="danger">
                                  <i className="bi bi-flag-fill" aria-hidden="true" /> Flagged
                                </strong>
                              )}
                              <div>
                                <Stars rating={r.rating} />
                              </div>
                              {r.comment}
                            </td>
                            <td>
                              <div className="row-actions">
                                {isFlagged && (
                                  <button
                                    type="button"
                                    className="link-button"
                                    aria-busy={unflagging}
                                    disabled={unflagging || deleting}
                                    onClick={() => void handleUnflagReview(r)}
                                  >
                                    Clear flag
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="link-button danger"
                                  aria-busy={deleting}
                                  disabled={unflagging || deleting}
                                  onClick={() => void handleDeleteReview(r)}
                                >
                                  <i className="bi bi-trash" aria-hidden="true" /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === 'analytics' && (
            <>
              <div className="section-head">
                <h2>By location</h2>
                <a href="/api/admin/export.csv" className="btn btn-secondary btn-sm">
                  <i className="bi bi-download" aria-hidden="true" /> Export CSV
                </a>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Location</th>
                      <th scope="col">Dishes</th>
                      <th scope="col">Votes</th>
                      <th scope="col">Approval</th>
                      <th scope="col">Avg rating</th>
                      <th scope="col">Top pick</th>
                      <th scope="col">Needs work</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byLocation.map((loc) => (
                      <tr key={loc.name}>
                        <td>{loc.name}</td>
                        <td>
                          {loc.active_dish_count} of {loc.dish_count} on menu
                        </td>
                        <td className="nowrap">
                          {loc.total_votes}{' '}
                          <span className="muted">
                            ({loc.upvotes} up, {loc.downvotes} down)
                          </span>
                        </td>
                        <td>{loc.approval_pct === null ? '-' : `${loc.approval_pct}%`}</td>
                        <td>
                          {loc.avg_rating === null
                            ? '-'
                            : `${loc.avg_rating.toFixed(1)} (${loc.review_count})`}
                        </td>
                        <td>{loc.top_dish_name || '-'}</td>
                        <td>{loc.bottom_dish_name || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
