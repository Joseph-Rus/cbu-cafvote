const express = require('express');
const { db } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const {
  asString,
  cleanText,
  parsePositiveInt,
  parseDietaryList,
  parseAllergenString,
  isValidMealPeriod,
  escapeCsvCell
} = require('../middleware/validate');
const { findDishes, byScore, worstFirst, needsWork } = require('../services/dishes');
const { listPolls } = require('../services/polls');

const router = express.Router();

router.use('/api/admin', requireAdmin);

const ADMIN_ORDER = 'l.id, d.is_active DESC, d.name';

function readAllergens(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => cleanText(item, 40)).filter(Boolean).slice(0, 10);
  }
  return parseAllergenString(raw);
}

function readDish(body) {
  const dish = {
    name: cleanText(body.name, 100),
    description: cleanText(body.description, 300),
    locationId: parsePositiveInt(body.location_id),
    station: cleanText(body.station, 60),
    mealPeriod: cleanText(body.meal_period),
    dietaryTags: JSON.stringify(parseDietaryList(body.dietary_tags)),
    allergens: JSON.stringify(readAllergens(body.allergens)),
    isActive: body.is_active ? 1 : 0
  };
  if (dish.name.length < 2) {
    return { error: 'Dish name must be at least 2 characters.' };
  }
  if (!db.prepare('SELECT id FROM locations WHERE id = ?').get(dish.locationId)) {
    return { error: 'Pick a dining location.' };
  }
  if (dish.station.length < 2) {
    return { error: 'Station must be at least 2 characters.' };
  }
  if (!isValidMealPeriod(dish.mealPeriod)) {
    return { error: 'Pick a meal period.' };
  }
  return dish;
}

function locationStats(location, dishes) {
  const here = dishes.filter((d) => d.location_id === location.id);
  const serving = here.filter((d) => d.is_active);
  const upvotes = here.reduce((sum, d) => sum + d.upvotes, 0);
  const downvotes = here.reduce((sum, d) => sum + d.downvotes, 0);
  const reviewCount = here.reduce((sum, d) => sum + d.review_count, 0);
  const ratingSum = here.reduce((sum, d) => sum + (d.avg_rating || 0) * d.review_count, 0);

  return {
    name: location.name,
    dish_count: here.length,
    active_dish_count: serving.length,
    upvotes,
    downvotes,
    total_votes: upvotes + downvotes,
    approval_pct: upvotes + downvotes > 0 ? Math.round((upvotes / (upvotes + downvotes)) * 100) : null,
    review_count: reviewCount,
    avg_rating: reviewCount > 0 ? Math.round((ratingSum / reviewCount) * 10) / 10 : null,
    top_dish_name: [...serving].sort(byScore)[0]?.name ?? null,
    bottom_dish_name: serving.filter(needsWork).sort(worstFirst)[0]?.name ?? null
  };
}

router.get('/api/admin', (req, res) => {
  const locations = db.prepare('SELECT * FROM locations ORDER BY id').all();
  const dishes = findDishes(null, '', [], ADMIN_ORDER);

  const suggestions = db.prepare(`
    SELECT
      s.*,
      u.display_name AS author_name,
      l.short_name AS location_short_name,
      (SELECT COUNT(*) FROM suggestion_votes sv WHERE sv.suggestion_id = s.id) AS upvotes
    FROM suggestions s
    JOIN users u ON u.id = s.user_id
    JOIN locations l ON l.id = s.location_id
    ORDER BY CASE s.status WHEN 'open' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, upvotes DESC, s.created_at DESC
  `).all();

  const reviews = db
    .prepare(`
      SELECT r.*, u.display_name AS author_name, d.name AS dish_name, l.short_name AS location_short_name
      FROM reviews r
      JOIN users u ON u.id = r.user_id
      JOIN dishes d ON d.id = r.dish_id
      JOIN locations l ON l.id = d.location_id
      ORDER BY r.flagged DESC, r.created_at DESC, r.id DESC
    `)
    .all()
    .map((r) => ({ ...r, flagged: Boolean(r.flagged) }));

  return res.json({
    locations,
    dishes,
    polls: listPolls(null),
    suggestions,
    reviews,
    flaggedCount: reviews.filter((r) => r.flagged).length,
    byLocation: locations.map((loc) => locationStats(loc, dishes))
  });
});

router.post('/api/admin/dishes', (req, res) => {
  const dish = readDish(req.body);
  if (dish.error) {
    return res.status(400).json({ error: dish.error });
  }

  const result = db
    .prepare(`
      INSERT INTO dishes (location_id, name, description, station, meal_period, dietary_tags, allergens, is_active)
      VALUES (:locationId, :name, :description, :station, :mealPeriod, :dietaryTags, :allergens, :isActive)
    `)
    .run(dish);
  return res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.patch('/api/admin/dishes/:id', (req, res) => {
  const existing = db.prepare('SELECT id FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!existing) {
    return res.status(404).json({ error: "That dish doesn't exist anymore." });
  }
  const dish = readDish(req.body);
  if (dish.error) {
    return res.status(400).json({ error: dish.error });
  }

  db.prepare(`
    UPDATE dishes
    SET location_id = :locationId, name = :name, description = :description, station = :station,
        meal_period = :mealPeriod, dietary_tags = :dietaryTags, allergens = :allergens, is_active = :isActive
    WHERE id = :id
  `).run({ ...dish, id: existing.id });
  return res.json({ id: existing.id });
});

router.post('/api/admin/dishes/:id/toggle', (req, res) => {
  const dish = db.prepare('SELECT id, is_active FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!dish) {
    return res.status(404).json({ error: "That dish doesn't exist anymore." });
  }

  const nextActive = !dish.is_active;
  db.prepare('UPDATE dishes SET is_active = ? WHERE id = ?').run(nextActive ? 1 : 0, dish.id);
  return res.json({ id: dish.id, is_active: nextActive });
});

router.delete('/api/admin/dishes/:id', (req, res) => {
  const dish = db.prepare('SELECT id FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!dish) {
    return res.status(404).json({ error: "That dish doesn't exist anymore." });
  }

  // votes, reviews and bookmarks go with it through ON DELETE CASCADE
  db.prepare('DELETE FROM dishes WHERE id = ?').run(dish.id);
  return res.json({ ok: true });
});

router.post('/api/admin/polls', (req, res) => {
  const title = cleanText(req.body.title, 120);
  const description = cleanText(req.body.description, 300);
  const rawOptions = Array.isArray(req.body.options)
    ? req.body.options
    : asString(req.body.options_text).split(/\r?\n/);
  const options = rawOptions.map((line) => cleanText(line, 120)).filter(Boolean);

  if (title.length < 3) {
    return res.status(400).json({ error: 'Poll title must be at least 3 characters.' });
  }
  if (options.length < 2 || options.length > 5) {
    return res.status(400).json({ error: 'Give 2 to 5 options, one per line.' });
  }

  // blank location means the poll is for all of campus
  let locationId = null;
  if (req.body.location_id !== undefined && req.body.location_id !== null && req.body.location_id !== '') {
    locationId = db.prepare('SELECT id FROM locations WHERE id = ?').get(parsePositiveInt(req.body.location_id))?.id;
    if (!locationId) {
      return res.status(400).json({ error: 'Pick a real dining location or leave it on all campus.' });
    }
  }

  const insertPoll = db.prepare('INSERT INTO polls (title, description, location_id, created_by) VALUES (?, ?, ?, ?)');
  const insertOption = db.prepare('INSERT INTO poll_options (poll_id, label) VALUES (?, ?)');
  let pollId;
  // all or nothing so a failed option insert doesn't leave a poll with missing choices
  db.exec('BEGIN');
  try {
    pollId = Number(insertPoll.run(title, description, locationId, req.user.id).lastInsertRowid);
    for (const label of options) {
      insertOption.run(pollId, label);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return res.status(201).json({ id: pollId });
});

router.post('/api/admin/polls/:id/toggle', (req, res) => {
  const poll = db.prepare('SELECT id, is_open FROM polls WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!poll) {
    return res.status(404).json({ error: "That poll doesn't exist anymore." });
  }

  const nextOpen = !poll.is_open;
  db.prepare('UPDATE polls SET is_open = ? WHERE id = ?').run(nextOpen ? 1 : 0, poll.id);
  return res.json({ id: poll.id, is_open: nextOpen });
});

router.delete('/api/admin/polls/:id', (req, res) => {
  const poll = db.prepare('SELECT id FROM polls WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!poll) {
    return res.status(404).json({ error: "That poll doesn't exist anymore." });
  }

  db.prepare('DELETE FROM polls WHERE id = ?').run(poll.id);
  return res.json({ ok: true });
});

router.patch('/api/admin/suggestions/:id', (req, res) => {
  const suggestion = db.prepare('SELECT id FROM suggestions WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!suggestion) {
    return res.status(404).json({ error: "That suggestion doesn't exist anymore." });
  }
  const status = req.body.status;
  if (!['open', 'approved', 'declined'].includes(status)) {
    return res.status(400).json({ error: "Couldn't update that suggestion." });
  }

  db.prepare('UPDATE suggestions SET status = ? WHERE id = ?').run(status, suggestion.id);
  return res.json({ id: suggestion.id, status });
});

router.delete('/api/admin/suggestions/:id', (req, res) => {
  const suggestion = db.prepare('SELECT id FROM suggestions WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!suggestion) {
    return res.status(404).json({ error: "That suggestion doesn't exist anymore." });
  }

  db.prepare('DELETE FROM suggestions WHERE id = ?').run(suggestion.id);
  return res.json({ ok: true });
});

router.delete('/api/admin/reviews/:id', (req, res) => {
  const review = db.prepare('SELECT id FROM reviews WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!review) {
    return res.status(404).json({ error: "That review doesn't exist anymore." });
  }

  db.prepare('DELETE FROM reviews WHERE id = ?').run(review.id);
  return res.json({ ok: true });
});

router.post('/api/admin/reviews/:id/unflag', (req, res) => {
  const review = db.prepare('SELECT id FROM reviews WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!review) {
    return res.status(404).json({ error: "That review doesn't exist anymore." });
  }

  db.prepare('UPDATE reviews SET flagged = 0 WHERE id = ?').run(review.id);
  return res.json({ ok: true });
});

router.get('/api/admin/export.csv', (req, res) => {
  const header = ['Dish', 'Location', 'Station', 'Meal Period', 'Status', 'Upvotes', 'Downvotes',
    'Net Votes', 'Approval %', 'Avg Rating', 'Review Count'];
  const rows = findDishes(null, '', [], ADMIN_ORDER).map((d) => [
    d.name,
    d.location_name,
    d.station,
    d.meal_period,
    d.is_active ? 'Active' : 'Off Menu',
    d.upvotes,
    d.downvotes,
    d.net_votes,
    d.approval_pct === null ? '' : `${d.approval_pct}%`,
    d.avg_rating === null ? '' : d.avg_rating.toFixed(1),
    d.review_count
  ]);

  // RFC 4180 wants CRLF line endings
  const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cafvote-analytics.csv"');
  return res.send(csv);
});

module.exports = router;
