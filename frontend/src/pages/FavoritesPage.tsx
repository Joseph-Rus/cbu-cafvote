import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api';
import { DishCard } from '../components/DishCard';
import { useApp } from '../context/AppContext';
import type { Dish } from '../types';

interface FavoritesResponse {
  serving: Dish[];
  offMenu: Dish[];
}

export function FavoritesPage() {
  const { user, authReady } = useApp();
  const [serving, setServing] = useState<Dish[]>([]);
  const [offMenu, setOffMenu] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Watchlist - CafVote';
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    async function loadFavorites() {
      setLoading(true);
      setError(null);
      try {
        const data = await api<FavoritesResponse>('/api/favorites');
        if (cancelled) return;
        setServing(data.serving);
        setOffMenu(data.offMenu);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load your watchlist.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadFavorites();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  if (authReady && !user) {
    return <Navigate to="/login?next=/favorites" replace />;
  }

  function handleDishChange(updated: Dish) {
    setServing((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setOffMenu((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  }

  function handleUnfavorite(dishId: number) {
    setServing((prev) => prev.filter((d) => d.id !== dishId));
    setOffMenu((prev) => prev.filter((d) => d.id !== dishId));
  }

  return (
    <>
      <h1>Watchlist</h1>

      {error && (
        <p className="flash flash-error" role="alert">
          {error}
        </p>
      )}

      {!authReady || loading ? (
        <div className="loading-box" role="status" aria-busy="true">
          <span className="spinner" aria-hidden="true" />
          <span>Loading watchlist...</span>
        </div>
      ) : serving.length === 0 && offMenu.length === 0 ? (
        <div className="empty">
          <p>
            Nothing saved yet. Hit <i className="bi bi-bookmark" aria-hidden="true" />
            <span className="sr-only">the bookmark button</span> on any dish to keep track of it
            here.
          </p>
          <p>
            <Link to="/" className="btn">
              Browse the menu
            </Link>
          </p>
        </div>
      ) : (
        <>
          <h2>On the menu</h2>
          {serving.length === 0 ? (
            <p className="muted">None of your saved dishes are being served right now.</p>
          ) : (
            <div className="cards">
              {serving.map((dish) => (
                <DishCard
                  key={dish.id}
                  dish={dish}
                  onChange={handleDishChange}
                  onUnfavorite={handleUnfavorite}
                />
              ))}
            </div>
          )}

          <h2>Off the menu</h2>
          {offMenu.length === 0 ? (
            <p className="muted">Everything you saved is on the menu.</p>
          ) : (
            <div className="cards">
              {offMenu.map((dish) => (
                <DishCard
                  key={dish.id}
                  dish={dish}
                  onChange={handleDishChange}
                  onUnfavorite={handleUnfavorite}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
