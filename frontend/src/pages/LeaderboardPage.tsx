import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useApp } from '../context/AppContext';
import type { Dish, Location } from '../types';

interface LeaderboardResponse {
  locations: Location[];
  location: Location | null;
  meal: string;
  topDishes: Dish[];
  bottomDishes: Dish[];
}

export default function LeaderboardPage() {
  const { mealPeriods } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const locationSlug = searchParams.get('location') || '';
  const meal = searchParams.get('meal') || 'All';

  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Leaderboard - CafVote';
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (locationSlug) params.set('location', locationSlug);
    if (meal && meal !== 'All') params.set('meal', meal);
    const query = params.toString();
    try {
      const res = await api<LeaderboardResponse>(`/api/leaderboard${query ? `?${query}` : ''}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load leaderboard.');
    } finally {
      setLoading(false);
    }
  }, [locationSlug, meal]);

  useEffect(() => {
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  function updateParams(nextLocation: string, nextMeal: string) {
    const next = new URLSearchParams();
    if (nextLocation) next.set('location', nextLocation);
    if (nextMeal && nextMeal !== 'All') next.set('meal', nextMeal);
    setSearchParams(next);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void fetchLeaderboard();
  }

  const locations = data?.locations ?? [];
  const topDishes = data?.topDishes ?? [];
  const bottomDishes = data?.bottomDishes ?? [];

  return (
    <div aria-busy={loading}>
      <h1>Leaderboard</h1>

      <form className="filters filter-row" onSubmit={handleSubmit}>
        <label htmlFor="lb-location">
          Location
          <select
            id="lb-location"
            name="location"
            value={locationSlug}
            onChange={(e) => updateParams(e.target.value, meal)}
          >
            <option value="">All campus</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.slug}>
                {loc.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="lb-meal">
          Meal
          <select
            id="lb-meal"
            name="meal"
            value={meal}
            onChange={(e) => updateParams(locationSlug, e.target.value)}
          >
            <option value="All">All meals</option>
            {mealPeriods.map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn" disabled={loading}>
          {loading ? <span className="spinner" aria-hidden="true" /> : null}
          Filter
        </button>
        {(locationSlug || meal !== 'All') && (
          <button
            type="button"
            className="link-button"
            onClick={() => setSearchParams(new URLSearchParams())}
          >
            Reset
          </button>
        )}
      </form>

      {error && (
        <div className="flash flash-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void fetchLeaderboard()}>
            Try again
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="loading-box" role="status" aria-busy="true">
          <span className="spinner" aria-hidden="true" /> Loading leaderboard...
        </div>
      ) : (
        <>
          <h2>
            <i className="bi bi-trophy" aria-hidden="true" /> Top picks
          </h2>
          {topDishes.length === 0 ? (
            <p className="muted">No dishes for this filter yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Dish</th>
                    <th scope="col">Location</th>
                    <th scope="col">Net</th>
                    <th scope="col">Votes</th>
                    <th scope="col">Approval</th>
                    <th scope="col">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {topDishes.map((dish, i) => (
                    <tr key={dish.id}>
                      <td>{i + 1}</td>
                      <td>
                        <Link to={`/dishes/${dish.id}`}>{dish.name}</Link>
                      </td>
                      <td>
                        {dish.location_short_name} · {dish.station}
                      </td>
                      <td>
                        <strong>
                          {dish.net_votes > 0 ? '+' : ''}
                          {dish.net_votes}
                        </strong>
                      </td>
                      <td className="nowrap">
                        <i className="bi bi-hand-thumbs-up" aria-hidden="true" />
                        <span className="sr-only">Up</span> {dish.upvotes}
                        {'\u00a0\u00a0'}
                        <i className="bi bi-hand-thumbs-down" aria-hidden="true" />
                        <span className="sr-only">Down</span> {dish.downvotes}
                      </td>
                      <td>{dish.approval_pct === null ? '-' : `${dish.approval_pct}%`}</td>
                      <td>{dish.avg_rating === null ? '-' : dish.avg_rating.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2>Needs work</h2>
          {bottomDishes.length === 0 ? (
            <p className="muted">No downvoted dishes for this filter.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Dish</th>
                    <th scope="col">Location</th>
                    <th scope="col">Net</th>
                    <th scope="col">Votes</th>
                    <th scope="col">Reviews</th>
                  </tr>
                </thead>
                <tbody>
                  {bottomDishes.map((dish) => (
                    <tr key={dish.id}>
                      <td>
                        <Link to={`/dishes/${dish.id}`}>{dish.name}</Link>
                      </td>
                      <td>
                        {dish.location_short_name} · {dish.station}
                      </td>
                      <td>
                        <strong>
                          {dish.net_votes > 0 ? '+' : ''}
                          {dish.net_votes}
                        </strong>
                      </td>
                      <td className="nowrap">
                        <i className="bi bi-hand-thumbs-up" aria-hidden="true" />
                        <span className="sr-only">Up</span> {dish.upvotes}
                        {'\u00a0\u00a0'}
                        <i className="bi bi-hand-thumbs-down" aria-hidden="true" />
                        <span className="sr-only">Down</span> {dish.downvotes}
                      </td>
                      <td>
                        <Link to={`/dishes/${dish.id}#reviews`}>Read reviews</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
