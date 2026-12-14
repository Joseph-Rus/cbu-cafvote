import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { DishCard } from '../components/DishCard';
import { useApp } from '../context/AppContext';
import type { Dish, Location, MenuFilters } from '../types';

interface MenuResponse {
  locations: Location[];
  location: Location | null;
  stations: string[];
  dishes: Dish[];
  filters: MenuFilters;
}

const SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'top_voted', label: 'Top voted' },
  { value: 'highest_rated', label: 'Highest rated' },
  { value: 'most_reviewed', label: 'Most reviewed' },
  { value: 'newest', label: 'Newest' }
];

const DEFAULT_FILTERS: MenuFilters = {
  location: '',
  meal: 'All',
  q: '',
  dietary: [],
  station: '',
  sort: 'top_voted',
  showInactive: false,
  usingPrefs: false
};

export function MenuPage() {
  const { user, authReady, dietaryTags, mealPeriods } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [locations, setLocations] = useState<Location[]>([]);
  const [activeLocation, setActiveLocation] = useState<Location | null>(null);
  const [stations, setStations] = useState<string[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [filters, setFilters] = useState<MenuFilters>(DEFAULT_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [meal, setMeal] = useState('All');
  const [station, setStation] = useState('');
  const [sort, setSort] = useState('top_voted');
  const [selectedDietary, setSelectedDietary] = useState<string[]>([]);
  const [showInactive, setShowInactive] = useState(false);

  const queryString = searchParams.toString();
  const userPrefsKey = user
    ? `${user.id}:${user.apply_prefs_default}:${user.dietary_prefs.join(',')}`
    : 'guest';

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    async function loadMenu() {
      setLoading(true);
      setError(null);
      try {
        const url = queryString ? `/api/menu?${queryString}` : '/api/menu';
        const data = await api<MenuResponse>(url);
        if (cancelled) return;
        setLocations(data.locations);
        setActiveLocation(data.location);
        setStations(data.stations);
        setDishes(data.dishes);
        setFilters(data.filters);

        setQ(data.filters.q);
        setMeal(data.filters.meal);
        setStation(data.filters.station);
        setSort(data.filters.sort);
        setSelectedDietary(data.filters.dietary);
        setShowInactive(data.filters.showInactive);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load the menu.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, [queryString, authReady, userPrefsKey]);

  useEffect(() => {
    document.title = activeLocation ? `${activeLocation.name} - CafVote` : 'Campus menu - CafVote';
  }, [activeLocation]);

  function toggleDietary(tag: string) {
    setSelectedDietary((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }

  function handleFilterSubmit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (activeLocation) {
      next.set('location', activeLocation.slug);
    }
    next.set('ignore_prefs', '1');
    if (q.trim()) {
      next.set('q', q.trim());
    }
    if (meal && meal !== 'All') {
      next.set('meal', meal);
    }
    if (station) {
      next.set('station', station);
    }
    if (sort && sort !== 'top_voted') {
      next.set('sort', sort);
    }
    for (const tag of selectedDietary) {
      next.append('dietary', tag);
    }
    if (showInactive) {
      next.set('show_inactive', '1');
    }
    setSearchParams(next);
  }

  function handleDishChange(updated: Dish) {
    setDishes((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  }

  const homeUrl = activeLocation ? `/?location=${activeLocation.slug}` : '/';
  const ignorePrefsUrl = `${homeUrl}${activeLocation ? '&' : '?'}ignore_prefs=1`;
  const clearUrl = filters.usingPrefs ? ignorePrefsUrl : homeUrl;

  return (
    <>
      <h1>{activeLocation ? activeLocation.name : 'Campus menu'}</h1>

      {activeLocation && (
        <>
          <p className="muted">
            <i className="bi bi-geo-alt" aria-hidden="true" /> {activeLocation.building}
            {' · '}
            <i className="bi bi-clock" aria-hidden="true" /> {activeLocation.hours}
          </p>
          <p>{activeLocation.description}</p>
        </>
      )}

      <nav className="tabs" aria-label="Dining locations">
        <Link to="/" aria-current={!activeLocation ? 'page' : undefined}>
          All
        </Link>
        {locations.map((loc) => (
          <Link
            key={loc.id}
            to={`/?location=${loc.slug}`}
            aria-current={activeLocation?.id === loc.id ? 'page' : undefined}
          >
            {loc.short_name}
          </Link>
        ))}
      </nav>

      {filters.usingPrefs && (
        <p className="notice">
          Showing {filters.dietary.join(', ')} dishes from your profile.{' '}
          <Link to={ignorePrefsUrl}>Show everything</Link>
        </p>
      )}

      <form className="filters" onSubmit={handleFilterSubmit}>
        <div className="filter-row">
          <label className="grow">
            Search
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Dish, ingredient or station"
            />
          </label>
          <label>
            Meal
            <select value={meal} onChange={(e) => setMeal(e.target.value)}>
              <option value="All">All meals</option>
              {mealPeriods.map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>
          </label>
          <label>
            Station
            <select value={station} onChange={(e) => setStation(e.target.value)}>
              <option value="">All stations</option>
              {stations.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {dietaryTags.length > 0 && (
          <fieldset>
            <legend>Dietary</legend>
            {dietaryTags.map((tag) => (
              <label key={tag} className="check">
                <input
                  type="checkbox"
                  checked={selectedDietary.includes(tag)}
                  onChange={() => toggleDietary(tag)}
                />
                {tag}
              </label>
            ))}
          </fieldset>
        )}

        <div className="filter-row">
          <label className="check">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Include off-menu dishes
          </label>
          <button type="submit" className="btn">
            <i className="bi bi-search" aria-hidden="true" /> Apply
          </button>
          <Link to={clearUrl}>Clear filters</Link>
        </div>
      </form>

      {error && (
        <p className="flash flash-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="loading-box" role="status" aria-busy="true">
          <span className="spinner" aria-hidden="true" />
          <span>Loading menu...</span>
        </div>
      ) : (
        <>
          <p className="muted">
            {dishes.length} {dishes.length === 1 ? 'dish' : 'dishes'}
          </p>

          {dishes.length === 0 ? (
            <div className="empty">
              <p>Nothing matches those filters.</p>
              <p>
                <Link to={clearUrl}>Clear the filters</Link> or{' '}
                <Link to="/suggestions">suggest a dish</Link>.
              </p>
            </div>
          ) : (
            <div className="cards">
              {dishes.map((dish) => (
                <DishCard key={dish.id} dish={dish} onChange={handleDishChange} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
