const { db, parseJsonArray } = require('../db');

// every dish with its vote and review totals, plus the signed in user's own vote and bookmark
const DISH_SELECT = `
  SELECT
    d.*,
    l.slug AS location_slug,
    l.name AS location_name,
    l.short_name AS location_short_name,
    COALESCE(v.upvotes, 0) AS upvotes,
    COALESCE(v.downvotes, 0) AS downvotes,
    COALESCE(v.net_votes, 0) AS net_votes,
    r.avg_rating,
    COALESCE(r.review_count, 0) AS review_count,
    COALESCE(uv.value, 0) AS user_vote,
    fav.dish_id IS NOT NULL AS is_favorite
  FROM dishes d
  JOIN locations l ON l.id = d.location_id
  LEFT JOIN (
    SELECT
      dish_id,
      SUM(value = 1) AS upvotes,
      SUM(value = -1) AS downvotes,
      SUM(value) AS net_votes
    FROM dish_votes
    GROUP BY dish_id
  ) v ON v.dish_id = d.id
  LEFT JOIN (
    SELECT dish_id, AVG(rating) AS avg_rating, COUNT(*) AS review_count
    FROM reviews
    GROUP BY dish_id
  ) r ON r.dish_id = d.id
  LEFT JOIN dish_votes uv ON uv.dish_id = d.id AND uv.user_id = ?
  LEFT JOIN favorites fav ON fav.dish_id = d.id AND fav.user_id = ?
`;

function toDish(row) {
  const totalVotes = row.upvotes + row.downvotes;
  return {
    ...row,
    dietary_tags: parseJsonArray(row.dietary_tags),
    allergens: parseJsonArray(row.allergens),
    is_active: Boolean(row.is_active),
    is_favorite: Boolean(row.is_favorite),
    avg_rating: row.avg_rating === null ? null : Math.round(row.avg_rating * 10) / 10,
    approval_pct: totalVotes > 0 ? Math.round((row.upvotes / totalVotes) * 100) : null
  };
}

// userId can be null when nobody is signed in, then user_vote and is_favorite are just 0
function findDishes(userId, where = '', params = [], orderBy = 'd.name') {
  return db
    .prepare(`${DISH_SELECT} ${where} ORDER BY ${orderBy}`)
    .all(userId, userId, ...params)
    .map(toDish);
}

// best first: net score, then raw upvotes, then rating, then name so ties stay in a stable order
function byScore(a, b) {
  return (
    b.net_votes - a.net_votes ||
    b.upvotes - a.upvotes ||
    (b.avg_rating || 0) - (a.avg_rating || 0) ||
    a.name.localeCompare(b.name)
  );
}

function worstFirst(a, b) {
  return a.net_votes - b.net_votes || b.downvotes - a.downvotes || a.name.localeCompare(b.name);
}

function needsWork(dish) {
  return dish.net_votes < 0;
}

module.exports = { findDishes, byScore, worstFirst, needsWork };
