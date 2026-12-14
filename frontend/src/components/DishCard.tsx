import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useApp } from '../context/AppContext';
import type { Dish } from '../types';
import { Stars } from './Stars';

interface DishCardProps {
  dish: Dish;
  onChange?: (updated: Dish) => void;
  onUnfavorite?: (dishId: number) => void;
}

interface VoteResponse {
  userVote: -1 | 0 | 1;
  upvotes: number;
  downvotes: number;
  netVotes: number;
}

interface FavoriteResponse {
  isFavorite: boolean;
}

export function DishCard({ dish, onChange, onUnfavorite }: DishCardProps) {
  const { toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [voteBusy, setVoteBusy] = useState(false);
  const [favBusy, setFavBusy] = useState(false);

  const redirectToLogin = (message: string) => {
    toast(message, 'info');
    const next = encodeURIComponent(location.pathname + location.search);
    navigate(`/login?next=${next}`);
  };

  async function handleVote(value: 1 | -1) {
    if (voteBusy) return;
    setVoteBusy(true);
    try {
      const data = await api<VoteResponse>(`/api/dishes/${dish.id}/vote`, {
        method: 'POST',
        body: { value }
      });
      onChange?.({
        ...dish,
        user_vote: data.userVote,
        upvotes: data.upvotes,
        downvotes: data.downvotes,
        net_votes: data.netVotes
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        redirectToLogin('Sign in to vote on dishes.');
      } else {
        toast(err instanceof Error ? err.message : 'Something went wrong.', 'error');
      }
    } finally {
      setVoteBusy(false);
    }
  }

  async function handleFavorite() {
    if (favBusy) return;
    setFavBusy(true);
    try {
      const data = await api<FavoriteResponse>(`/api/dishes/${dish.id}/favorite`, {
        method: 'POST'
      });
      toast(
        data.isFavorite ? 'Saved to your watchlist.' : 'Removed from your watchlist.',
        'success'
      );
      onChange?.({ ...dish, is_favorite: data.isFavorite });
      if (!data.isFavorite) {
        onUnfavorite?.(dish.id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        redirectToLogin('Sign in to save dishes to your watchlist.');
      } else {
        toast(err instanceof Error ? err.message : 'Something went wrong.', 'error');
      }
    } finally {
      setFavBusy(false);
    }
  }

  return (
    <article className={dish.is_active ? 'card' : 'card off-menu'}>
      <h3>
        <Link to={`/dishes/${dish.id}`}>{dish.name}</Link>
      </h3>
      <p className="muted">
        {dish.location_short_name} · {dish.station} · {dish.meal_period}
        {!dish.is_active && (
          <>
            {' '}
            · <strong>Off menu</strong>
          </>
        )}
      </p>
      {dish.description && <p>{dish.description}</p>}
      {dish.dietary_tags.length > 0 && (
        <ul className="tags" aria-label="Dietary tags">
          {dish.dietary_tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      )}
      <p className="rating">
        {dish.avg_rating === null ? (
          <span className="muted">No reviews yet</span>
        ) : (
          <>
            <Stars rating={Math.round(dish.avg_rating)} />{' '}
            <span>{dish.avg_rating.toFixed(1)}</span>{' '}
            <span className="muted">
              ({dish.review_count} {dish.review_count === 1 ? 'review' : 'reviews'})
            </span>
          </>
        )}
      </p>
      <div className="card-actions">
        <div className="votes">
          <button
            type="button"
            className="icon-button"
            aria-pressed={dish.user_vote === 1}
            aria-busy={voteBusy}
            disabled={voteBusy}
            onClick={() => void handleVote(1)}
          >
            <i
              className={`bi bi-hand-thumbs-up${dish.user_vote === 1 ? '-fill' : ''}`}
              aria-hidden="true"
            />
            <span className="sr-only">Upvotes for {dish.name}:</span>
            <span>{dish.upvotes}</span>
          </button>
          <button
            type="button"
            className="icon-button"
            aria-pressed={dish.user_vote === -1}
            aria-busy={voteBusy}
            disabled={voteBusy}
            onClick={() => void handleVote(-1)}
          >
            <i
              className={`bi bi-hand-thumbs-down${dish.user_vote === -1 ? '-fill' : ''}`}
              aria-hidden="true"
            />
            <span className="sr-only">Downvotes for {dish.name}:</span>
            <span>{dish.downvotes}</span>
          </button>
        </div>

        <button
          type="button"
          className="icon-button"
          aria-pressed={dish.is_favorite}
          aria-busy={favBusy}
          disabled={favBusy}
          title="Watchlist"
          onClick={() => void handleFavorite()}
        >
          <i
            className={`bi bi-bookmark${dish.is_favorite ? '-fill' : ''}`}
            aria-hidden="true"
          />
          <span className="sr-only">Save {dish.name} to your watchlist</span>
        </button>
      </div>
    </article>
  );
}
