const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { cleanText, parseDietaryList, parsePositiveInt, isValidMealPeriod } = require('../middleware/validate');
const { findDishes, byScore } = require('../services/dishes');

const router = express.Router();

const SORTS = {
  top_voted: byScore,
  highest_rated: (a, b) =>
    (b.avg_rating ?? -1) - (a.avg_rating ?? -1) || b.review_count - a.review_count || byScore(a, b),
  most_reviewed: (a, b) => b.review_count - a.review_count || byScore(a, b),
  newest: (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id
};

function parseDietaryQuery(raw) {
  if (raw === undefined) return [];
  const items = Array.isArray(raw)
    ? raw.flatMap((entry) => (typeof entry === 'string' ? entry.split(',') : []))
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  return [...new Set(parseDietaryList(items.map((tag) => tag.trim())))];
}

router.get('/api/menu', (req, res) => {
  const locations = db.prepare('SELECT * FROM locations ORDER BY id').all();
  const location = locations.find((loc) => loc.slug === req.query.location) || null;
  const locationSlug = location ? location.slug : '';
  const meal = isValidMealPeriod(req.query.meal) ? req.query.meal : 'All';
  const q = cleanText(req.query.q, 80);
  const station = cleanText(req.query.station, 60);
  const showInactive = req.query.show_inactive === '1';
  // hasOwn so ?sort=__proto__ can't pick something that isn't a comparator
  const sort = Object.hasOwn(SORTS, req.query.sort) ? req.query.sort : 'top_voted';

  // use saved diet prefs until the user picks their own tags or opts out with ignore_prefs=1
  let dietary = parseDietaryQuery(req.query.dietary);
  const usingPrefs = Boolean(
    req.query.dietary === undefined &&
    req.user?.apply_prefs_default &&
    req.user.dietary_prefs.length > 0 &&
    req.query.ignore_prefs !== '1'
  );
  if (usingPrefs) {
    dietary = req.user.dietary_prefs;
  }

  const conditions = [];
  const params = [];
  if (location) {
    conditions.push('d.location_id = ?');
    params.push(location.id);
  }
  if (meal !== 'All') {
    conditions.push('d.meal_period = ?');
    params.push(meal);
  }
  if (station) {
    conditions.push('d.station = ?');
    params.push(station);
  }
  if (!showInactive) {
    conditions.push('d.is_active = 1');
  }
  if (q) {
    // sqlite LIKE already ignores case
    conditions.push('(d.name LIKE ? OR d.description LIKE ? OR d.station LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // tags are stored as a json string, so filter them here instead of in sql
  const dishes = findDishes(req.user?.id ?? null, where, params)
    .filter((dish) => dietary.every((tag) => dish.dietary_tags.includes(tag)))
    .sort(SORTS[sort]);

  const stations = db
    .prepare(`SELECT DISTINCT station FROM dishes ${location ? 'WHERE location_id = ?' : ''} ORDER BY station`)
    .all(...(location ? [location.id] : []))
    .map((row) => row.station);

  return res.json({
    locations,
    location,
    stations,
    dishes,
    filters: { location: locationSlug, meal, q, dietary, station, sort, showInactive, usingPrefs }
  });
});

router.get('/api/dishes/:id', (req, res) => {
  const userId = req.user?.id ?? null;
  const [dish] = findDishes(userId, 'WHERE d.id = ?', [parsePositiveInt(req.params.id)]);
  if (!dish) {
    return res.status(404).json({ error: "That dish doesn't exist." });
  }

  const nutrition = db.prepare('SELECT * FROM dish_nutrition WHERE dish_id = ?').get(dish.id) || null;
  const reviews = db
    .prepare(`
      SELECT r.*, u.display_name AS author_name
      FROM reviews r
      JOIN users u ON u.id = r.user_id
      WHERE r.dish_id = ?
      ORDER BY r.created_at DESC, r.id DESC
    `)
    .all(dish.id)
    .map((r) => ({ ...r, flagged: Boolean(r.flagged) }));

  const ratingBreakdown = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => r.rating === stars).length;
    return { stars, count, pct: reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0 };
  });

  return res.json({
    dish,
    nutrition,
    reviews,
    userReview: reviews.find((r) => r.user_id === userId) || null,
    ratingBreakdown
  });
});

router.get('/api/favorites', requireAuth, (req, res) => {
  const favorites = findDishes(req.user.id, 'WHERE fav.dish_id IS NOT NULL');
  return res.json({
    serving: favorites.filter((dish) => dish.is_active),
    offMenu: favorites.filter((dish) => !dish.is_active)
  });
});

router.post('/api/dishes/:id/favorite', requireAuth, (req, res) => {
  const dish = db.prepare('SELECT id FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!dish) {
    return res.status(404).json({ error: "That dish doesn't exist." });
  }

  const removed = db
    .prepare('DELETE FROM favorites WHERE user_id = ? AND dish_id = ?')
    .run(req.user.id, dish.id).changes > 0;
  if (!removed) {
    db.prepare('INSERT INTO favorites (user_id, dish_id) VALUES (?, ?)').run(req.user.id, dish.id);
  }

  return res.json({ dishId: dish.id, isFavorite: !removed });
});

module.exports = router;
