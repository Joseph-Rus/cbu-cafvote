import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { Stars } from '../components/Stars';
import { useApp } from '../context/AppContext';
import type { Dish, Nutrition, RatingRow, Review } from '../types';

interface DishDetailResponse {
  dish: Dish;
  nutrition: Nutrition | null;
  reviews: Review[];
  userReview: Review | null;
  ratingBreakdown: RatingRow[];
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

interface NutritionResponse {
  nutrition: Nutrition | null;
}

const STAR_OPTIONS = [5, 4, 3, 2, 1];

export function DishPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, toast, confirmAction } = useApp();

  const [dish, setDish] = useState<Dish | null>(null);
  const [nutrition, setNutrition] = useState<Nutrition | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [userReview, setUserReview] = useState<Review | null>(null);
  const [ratingBreakdown, setRatingBreakdown] = useState<RatingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [voteBusy, setVoteBusy] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [nutritionBusy, setNutritionBusy] = useState(false);

  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);

  const [actionReviewId, setActionReviewId] = useState<number | null>(null);

  const loadDish = useCallback(async () => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    try {
      const data = await api<DishDetailResponse>(`/api/dishes/${id}`);
      setDish(data.dish);
      setNutrition(data.nutrition);
      setReviews(data.reviews);
      setUserReview(data.userReview);
      setRatingBreakdown(data.ratingBreakdown);
      setNotFound(false);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
        setDish(null);
      } else {
        setError(err instanceof Error ? err.message : 'Could not load this dish.');
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void loadDish();
  }, [loadDish, user?.id]);

  useEffect(() => {
    if (dish) {
      document.title = `${dish.name} - CafVote`;
    } else if (notFound) {
      document.title = 'Dish not found - CafVote';
    }
  }, [dish, notFound]);

  function redirectToLogin(message: string) {
    toast(message, 'info');
    navigate(`/login?next=${encodeURIComponent(`/dishes/${id ?? ''}`)}`);
  }

  async function handleVote(value: 1 | -1) {
    if (!dish || voteBusy) return;
    setVoteBusy(true);
    try {
      const data = await api<VoteResponse>(`/api/dishes/${dish.id}/vote`, {
        method: 'POST',
        body: { value }
      });
      setDish({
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
    if (!dish || favBusy) return;
    setFavBusy(true);
    try {
      const data = await api<FavoriteResponse>(`/api/dishes/${dish.id}/favorite`, {
        method: 'POST'
      });
      setDish({ ...dish, is_favorite: data.isFavorite });
      toast(
        data.isFavorite ? 'Saved to your watchlist.' : 'Removed from your watchlist.',
        'success'
      );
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

  async function handleNutritionLookup() {
    if (!dish || nutritionBusy) return;
    setNutritionBusy(true);
    try {
      const data = await api<NutritionResponse>(`/api/dishes/${dish.id}/nutrition`, {
        method: 'POST'
      });
      if (data.nutrition) {
        setNutrition(data.nutrition);
        toast('Nutrition updated from USDA FoodData Central.', 'success');
      } else {
        toast("Couldn't get nutrition from USDA right now. Try again in a bit.", 'error');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        redirectToLogin('Sign in to look up live nutrition.');
      } else {
        toast(
          err instanceof Error
            ? err.message
            : "Couldn't get nutrition from USDA right now. Try again in a bit.",
          'error'
        );
      }
    } finally {
      setNutritionBusy(false);
    }
  }

  async function handleCreateReview(event: FormEvent) {
    event.preventDefault();
    if (!dish || reviewBusy) return;
    setReviewError(null);
    if (newComment.trim().length < 5) {
      setReviewError('Reviews need at least 5 characters.');
      return;
    }
    setReviewBusy(true);
    try {
      await api(`/api/dishes/${dish.id}/reviews`, {
        method: 'POST',
        body: { rating: newRating, comment: newComment.trim() }
      });
      setNewRating(5);
      setNewComment('');
      toast('Thanks for the review!', 'success');
      await loadDish();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Could not post review.');
    } finally {
      setReviewBusy(false);
    }
  }

  function startEdit(review: Review) {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditComment(review.comment);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingReviewId(null);
    setEditError(null);
  }

  async function handleSaveEdit(event: FormEvent, reviewId: number) {
    event.preventDefault();
    if (editBusy) return;
    setEditError(null);
    if (editComment.trim().length < 5) {
      setEditError('Reviews need at least 5 characters.');
      return;
    }
    setEditBusy(true);
    try {
      await api(`/api/reviews/${reviewId}`, {
        method: 'PATCH',
        body: { rating: editRating, comment: editComment.trim() }
      });
      setEditingReviewId(null);
      toast('Review updated.', 'success');
      await loadDish();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update review.');
    } finally {
      setEditBusy(false);
    }
  }

  async function handleDeleteReview(reviewId: number) {
    const confirmed = await confirmAction('Delete this review?');
    if (!confirmed) return;
    setActionReviewId(reviewId);
    try {
      await api(`/api/reviews/${reviewId}`, { method: 'DELETE' });
      if (editingReviewId === reviewId) {
        setEditingReviewId(null);
      }
      toast('Review deleted.', 'success');
      await loadDish();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete review.', 'error');
    } finally {
      setActionReviewId(null);
    }
  }

  async function handleFlagReview(reviewId: number) {
    setActionReviewId(reviewId);
    try {
      await api(`/api/reviews/${reviewId}/flag`, { method: 'POST' });
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, flagged: true } : r))
      );
      toast('Thanks, dining staff will take a look at that review.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not report review.', 'error');
    } finally {
      setActionReviewId(null);
    }
  }

  if (loading) {
    return (
      <div className="loading-box" role="status" aria-busy="true">
        <span className="spinner" aria-hidden="true" />
        <span>Loading dish...</span>
      </div>
    );
  }

  if (notFound || !dish) {
    return (
      <div className="narrow">
        <div className="card">
          <h1>Dish not found</h1>
          <p className="muted">That dish doesn&apos;t exist or may have been removed.</p>
          <p>
            <Link to="/" className="btn">
              Back to menu
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {error && (
        <p className="flash flash-error" role="alert">
          {error}
        </p>
      )}

      <p>
        <Link to={`/?location=${dish.location_slug}`} className="back-link">
          <i className="bi bi-chevron-left" aria-hidden="true" />
          {dish.location_name}
        </Link>
      </p>

      <h1>{dish.name}</h1>
      <p className="muted">
        {dish.station} · {dish.meal_period} ·{' '}
        {dish.is_active ? 'On the menu' : <strong>Off menu</strong>}
      </p>
      {dish.description && <p>{dish.description}</p>}

      <dl className="facts">
        <dt>Dietary</dt>
        <dd>{dish.dietary_tags.join(', ') || 'None listed'}</dd>
        <dt>Allergens</dt>
        <dd>{dish.allergens.join(', ') || 'None listed'}</dd>
      </dl>

      <div className="row-actions">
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

      <section id="nutrition">
        <h2>Nutrition</h2>
        {nutrition ? (
          <>
            <dl className="macros">
              <div>
                <dt>Calories</dt>
                <dd>{nutrition.calories ?? '-'}</dd>
              </div>
              <div>
                <dt>Protein</dt>
                <dd>{nutrition.protein_g === null ? '-' : `${nutrition.protein_g} g`}</dd>
              </div>
              <div>
                <dt>Carbs</dt>
                <dd>{nutrition.carbs_g === null ? '-' : `${nutrition.carbs_g} g`}</dd>
              </div>
              <div>
                <dt>Fat</dt>
                <dd>{nutrition.fat_g === null ? '-' : `${nutrition.fat_g} g`}</dd>
              </div>
              <div>
                <dt>Fiber</dt>
                <dd>{nutrition.fiber_g === null ? '-' : `${nutrition.fiber_g} g`}</dd>
              </div>
            </dl>
            <p className="muted">
              Per {nutrition.serving_size}, from the closest USDA FoodData Central match: &ldquo;
              {nutrition.matched_name}&rdquo;.
            </p>
          </>
        ) : (
          <p className="muted">No nutrition info yet.</p>
        )}

        {user ? (
          <div className="nutrition-action">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleNutritionLookup()}
              disabled={nutritionBusy}
              aria-busy={nutritionBusy}
            >
              {nutritionBusy ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Looking up on USDA...
                </>
              ) : (
                <>
                  <i className="bi bi-arrow-repeat" aria-hidden="true" />{' '}
                  {nutrition ? 'Refresh from USDA' : 'Look up on USDA'}
                </>
              )}
            </button>
          </div>
        ) : (
          <p className="muted">
            <Link to={`/login?next=/dishes/${dish.id}`}>Sign in</Link> to look up live nutrition
            from USDA.
          </p>
        )}
      </section>

      <section id="reviews">
        <h2>Reviews</h2>

        {reviews.length > 0 && dish.avg_rating !== null && (
          <>
            <p>
              <strong>{dish.avg_rating.toFixed(1)}</strong> out of 5 from {reviews.length}{' '}
              {reviews.length === 1 ? 'review' : 'reviews'}
            </p>
            <table className="breakdown">
              <caption className="sr-only">How many reviews gave each star rating</caption>
              <tbody>
                {ratingBreakdown.map((row) => (
                  <tr key={row.stars}>
                    <th scope="row">
                      {row.stars} <i className="bi bi-star-fill" aria-hidden="true" />
                      <span className="sr-only">stars</span>
                    </th>
                    <td>
                      <progress max={100} value={row.pct} aria-hidden="true" />
                    </td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {!user ? (
          <p>
            <Link to={`/login?next=/dishes/${dish.id}`}>Sign in</Link> to write a review.
          </p>
        ) : !userReview ? (
          <form className="card form" onSubmit={(e) => void handleCreateReview(e)}>
            <h3>Write a review</h3>
            {reviewError && (
              <p className="error" role="alert">
                {reviewError}
              </p>
            )}
            <label>
              Rating
              <select
                value={newRating}
                onChange={(e) => setNewRating(Number(e.target.value))}
                required
              >
                {STAR_OPTIONS.map((stars) => (
                  <option key={stars} value={stars}>
                    {stars} {stars === 1 ? 'star' : 'stars'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Review
              <textarea
                rows={3}
                minLength={5}
                maxLength={500}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="btn" disabled={reviewBusy} aria-busy={reviewBusy}>
              {reviewBusy ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Posting...
                </>
              ) : (
                'Post review'
              )}
            </button>
          </form>
        ) : null}

        {reviews.length === 0 && <p className="muted">No reviews yet.</p>}

        <ul className="reviews">
          {reviews.map((review) => {
            const isMine = Boolean(user && review.user_id === user.id);
            const isEditing = editingReviewId === review.id;
            const isFlagged = Boolean(review.flagged);
            const isBusy = actionReviewId === review.id;

            return (
              <li key={review.id} className="card">
                <div className="review-top">
                  <strong>{review.author_name}</strong>
                  <Stars rating={review.rating} />
                  <time className="muted" dateTime={review.created_at}>
                    {review.created_at.slice(0, 10)}
                  </time>
                </div>

                {isEditing ? (
                  <form
                    className="form review-edit"
                    onSubmit={(e) => void handleSaveEdit(e, review.id)}
                  >
                    {editError && (
                      <p className="error" role="alert">
                        {editError}
                      </p>
                    )}
                    <label>
                      Rating
                      <select
                        value={editRating}
                        onChange={(e) => setEditRating(Number(e.target.value))}
                        required
                      >
                        {STAR_OPTIONS.map((stars) => (
                          <option key={stars} value={stars}>
                            {stars} {stars === 1 ? 'star' : 'stars'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Review
                      <textarea
                        rows={3}
                        minLength={5}
                        maxLength={500}
                        value={editComment}
                        onChange={(e) => setEditComment(e.target.value)}
                        required
                      />
                    </label>
                    <div className="row-actions">
                      <button
                        type="submit"
                        className="btn btn-sm"
                        disabled={editBusy}
                        aria-busy={editBusy}
                      >
                        {editBusy ? (
                          <>
                            <span className="spinner" aria-hidden="true" /> Saving...
                          </>
                        ) : (
                          'Save'
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={cancelEdit}
                        disabled={editBusy}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <p>{review.comment}</p>
                )}

                {user && (
                  <div className="review-actions">
                    {isMine ? (
                      !isEditing && (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => startEdit(review)}
                        >
                          <i className="bi bi-pencil" aria-hidden="true" /> Edit
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        className="link-button"
                        disabled={isFlagged || isBusy}
                        aria-busy={isBusy}
                        onClick={() => void handleFlagReview(review.id)}
                      >
                        <i className="bi bi-flag" aria-hidden="true" />{' '}
                        {isFlagged ? 'Reported' : 'Report'}
                      </button>
                    )}
                    {(isMine || user.role === 'admin') && (
                      <button
                        type="button"
                        className="link-button danger"
                        disabled={isBusy}
                        aria-busy={isBusy}
                        onClick={() => void handleDeleteReview(review.id)}
                      >
                        <i className="bi bi-trash" aria-hidden="true" /> Delete
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
