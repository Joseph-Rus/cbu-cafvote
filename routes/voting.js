const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { cleanText, cleanMultiline, parsePositiveInt, isValidMealPeriod } = require('../middleware/validate');
const { findDishes, byScore, worstFirst, needsWork } = require('../services/dishes');
const { listPolls } = require('../services/polls');

const router = express.Router();

function readReview(body) {
  const rating = Number(body.rating);
  const comment = cleanMultiline(body.comment, 500);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: 'Pick a rating from 1 to 5 stars.' };
  }
  if (comment.length < 5) {
    return { error: 'Reviews need at least 5 characters.' };
  }
  return { rating, comment };
}

function findReview(req) {
  return db.prepare('SELECT id, user_id, dish_id FROM reviews WHERE id = ?').get(parsePositiveInt(req.params.id));
}

function loadReviewById(id) {
  const row = db
    .prepare(`
      SELECT r.*, u.display_name AS author_name
      FROM reviews r
      JOIN users u ON u.id = r.user_id
      WHERE r.id = ?
    `)
    .get(id);
  return row ? { ...row, flagged: Boolean(row.flagged) } : null;
}

function loadSuggestionById(id, userId) {
  const row = db
    .prepare(`
      SELECT
        s.*,
        u.display_name AS author_name,
        l.short_name AS location_short_name,
        COALESCE(sv.upvotes, 0) AS upvotes,
        mine.user_id IS NOT NULL AS user_upvoted
      FROM suggestions s
      JOIN users u ON u.id = s.user_id
      JOIN locations l ON l.id = s.location_id
      LEFT JOIN (
        SELECT suggestion_id, COUNT(*) AS upvotes FROM suggestion_votes GROUP BY suggestion_id
      ) sv ON sv.suggestion_id = s.id
      LEFT JOIN suggestion_votes mine ON mine.suggestion_id = s.id AND mine.user_id = ?
      WHERE s.id = ?
    `)
    .get(userId, id);
  return row ? { ...row, user_upvoted: Boolean(row.user_upvoted) } : null;
}

router.post('/api/dishes/:id/vote', requireAuth, (req, res) => {
  const dish = db.prepare('SELECT id FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!dish) {
    return res.status(404).json({ error: "That dish doesn't exist." });
  }
  const value = Number(req.body.value);
  if (value !== 1 && value !== -1) {
    return res.status(400).json({ error: 'A vote has to be up or down.' });
  }

  // clicking the same vote again takes it back, clicking the other one switches it
  const existing = db.prepare('SELECT value FROM dish_votes WHERE user_id = ? AND dish_id = ?').get(req.user.id, dish.id);
  if (existing?.value === value) {
    db.prepare('DELETE FROM dish_votes WHERE user_id = ? AND dish_id = ?').run(req.user.id, dish.id);
  } else {
    db.prepare(`
      INSERT INTO dish_votes (user_id, dish_id, value) VALUES (?, ?, ?)
      ON CONFLICT (user_id, dish_id) DO UPDATE SET value = excluded.value
    `).run(req.user.id, dish.id, value);
  }

  const [updated] = findDishes(req.user.id, 'WHERE d.id = ?', [dish.id]);
  return res.json({
    dishId: dish.id,
    userVote: updated.user_vote,
    upvotes: updated.upvotes,
    downvotes: updated.downvotes,
    netVotes: updated.net_votes
  });
});

router.get('/api/leaderboard', (req, res) => {
  const locations = db.prepare('SELECT * FROM locations ORDER BY id').all();
  const location = locations.find((loc) => loc.slug === req.query.location) || null;
  const meal = isValidMealPeriod(req.query.meal) ? req.query.meal : 'All';

  const conditions = ['d.is_active = 1'];
  const params = [];
  if (location) {
    conditions.push('d.location_id = ?');
    params.push(location.id);
  }
  if (meal !== 'All') {
    conditions.push('d.meal_period = ?');
    params.push(meal);
  }
  const dishes = findDishes(null, `WHERE ${conditions.join(' AND ')}`, params);

  return res.json({
    locations,
    location,
    meal,
    topDishes: [...dishes].sort(byScore).slice(0, 10),
    bottomDishes: dishes.filter(needsWork).sort(worstFirst).slice(0, 5)
  });
});

router.get('/api/polls', (req, res) => {
  const polls = listPolls(req.user?.id ?? null);
  return res.json({
    openPolls: polls.filter((p) => p.is_open),
    closedPolls: polls.filter((p) => !p.is_open)
  });
});

router.post('/api/polls/:id/vote', requireAuth, (req, res) => {
  const poll = db.prepare('SELECT id, is_open FROM polls WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!poll) {
    return res.status(404).json({ error: "That poll doesn't exist." });
  }
  if (!poll.is_open) {
    return res.status(400).json({ error: 'This poll is closed.' });
  }
  const option = db
    .prepare('SELECT id FROM poll_options WHERE id = ? AND poll_id = ?')
    .get(parsePositiveInt(req.body.option_id), poll.id);
  if (!option) {
    return res.status(400).json({ error: 'Pick one of the options first.' });
  }

  // UNIQUE(poll_id, user_id) turns a second vote into a no-op
  const added = db
    .prepare('INSERT OR IGNORE INTO poll_votes (poll_id, option_id, user_id) VALUES (?, ?, ?)')
    .run(poll.id, option.id, req.user.id).changes > 0;
  if (!added) {
    return res.status(409).json({ error: 'You already voted in this poll.' });
  }

  const updated = listPolls(req.user.id).find((p) => p.id === poll.id);
  return res.json({ poll: updated });
});

router.post('/api/dishes/:id/reviews', requireAuth, (req, res) => {
  const dish = db.prepare('SELECT id FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!dish) {
    return res.status(404).json({ error: "That dish doesn't exist." });
  }
  const review = readReview(req.body);
  if (review.error) {
    return res.status(400).json({ error: review.error });
  }

  // UNIQUE(user_id, dish_id) means one review each, they can edit it instead
  const result = db
    .prepare('INSERT OR IGNORE INTO reviews (user_id, dish_id, rating, comment) VALUES (?, ?, ?, ?)')
    .run(req.user.id, dish.id, review.rating, review.comment);
  if (result.changes === 0) {
    return res.status(409).json({ error: 'You already reviewed this dish. You can edit your review instead.' });
  }

  return res.status(201).json({ review: loadReviewById(Number(result.lastInsertRowid)) });
});

router.patch('/api/reviews/:id', requireAuth, (req, res) => {
  const existing = findReview(req);
  if (!existing) {
    return res.status(404).json({ error: "That review doesn't exist." });
  }
  if (existing.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own reviews.' });
  }
  const review = readReview(req.body);
  if (review.error) {
    return res.status(400).json({ error: review.error });
  }

  db.prepare("UPDATE reviews SET rating = ?, comment = ?, updated_at = datetime('now') WHERE id = ?").run(
    review.rating,
    review.comment,
    existing.id
  );
  return res.json({ review: loadReviewById(existing.id) });
});

router.delete('/api/reviews/:id', requireAuth, (req, res) => {
  const review = findReview(req);
  if (!review) {
    return res.status(404).json({ error: "That review doesn't exist." });
  }
  if (review.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete your own reviews.' });
  }

  db.prepare('DELETE FROM reviews WHERE id = ?').run(review.id);
  return res.json({ ok: true });
});

router.post('/api/reviews/:id/flag', requireAuth, (req, res) => {
  const review = findReview(req);
  if (!review) {
    return res.status(404).json({ error: "That review doesn't exist." });
  }

  db.prepare('UPDATE reviews SET flagged = 1 WHERE id = ?').run(review.id);
  return res.json({ ok: true });
});

router.get('/api/suggestions', (req, res) => {
  const locations = db.prepare('SELECT * FROM locations ORDER BY id').all();
  const location = locations.find((loc) => loc.slug === req.query.location) || null;
  const status = ['open', 'approved', 'declined'].includes(req.query.status) ? req.query.status : 'all';

  const conditions = [];
  const params = [req.user?.id ?? null];
  if (status !== 'all') {
    conditions.push('s.status = ?');
    params.push(status);
  }
  if (location) {
    conditions.push('s.location_id = ?');
    params.push(location.id);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const suggestions = db
    .prepare(`
      SELECT
        s.*,
        u.display_name AS author_name,
        l.short_name AS location_short_name,
        COALESCE(sv.upvotes, 0) AS upvotes,
        mine.user_id IS NOT NULL AS user_upvoted
      FROM suggestions s
      JOIN users u ON u.id = s.user_id
      JOIN locations l ON l.id = s.location_id
      LEFT JOIN (
        SELECT suggestion_id, COUNT(*) AS upvotes FROM suggestion_votes GROUP BY suggestion_id
      ) sv ON sv.suggestion_id = s.id
      LEFT JOIN suggestion_votes mine ON mine.suggestion_id = s.id AND mine.user_id = ?
      ${where}
      ORDER BY upvotes DESC, s.created_at DESC, s.id DESC
    `)
    .all(...params)
    .map((s) => ({ ...s, user_upvoted: Boolean(s.user_upvoted) }));

  return res.json({
    locations,
    status,
    location,
    suggestions
  });
});

router.post('/api/suggestions', requireAuth, (req, res) => {
  const dishName = cleanText(req.body.dish_name, 80);
  const location = db.prepare('SELECT id FROM locations WHERE id = ?').get(parsePositiveInt(req.body.location_id));
  const mealPeriod = cleanText(req.body.meal_period);
  const reason = cleanMultiline(req.body.reason, 300);

  if (dishName.length < 2) {
    return res.status(400).json({ error: 'Dish name must be at least 2 characters.' });
  }
  if (!location) {
    return res.status(400).json({ error: 'Pick a dining location.' });
  }
  if (!isValidMealPeriod(mealPeriod)) {
    return res.status(400).json({ error: 'Pick a meal period.' });
  }
  if (reason.length < 5) {
    return res.status(400).json({ error: 'Give a short reason (at least 5 characters).' });
  }
  const duplicate = db
    .prepare(`
      SELECT id FROM suggestions
      WHERE location_id = ? AND dish_name = ? COLLATE NOCASE AND status IN ('open', 'approved')
    `)
    .get(location.id, dishName);
  if (duplicate) {
    return res.status(409).json({ error: 'Someone already suggested that dish here. Upvote theirs instead!' });
  }

  const result = db
    .prepare('INSERT INTO suggestions (user_id, location_id, dish_name, meal_period, reason) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, location.id, dishName, mealPeriod, reason);
  const suggestionId = Number(result.lastInsertRowid);
  db.prepare('INSERT INTO suggestion_votes (suggestion_id, user_id) VALUES (?, ?)').run(suggestionId, req.user.id);

  return res.status(201).json({ suggestion: loadSuggestionById(suggestionId, req.user.id) });
});

router.post('/api/suggestions/:id/upvote', requireAuth, (req, res) => {
  const suggestion = db.prepare('SELECT id FROM suggestions WHERE id = ?').get(parsePositiveInt(req.params.id));
  if (!suggestion) {
    return res.status(404).json({ error: "That suggestion doesn't exist." });
  }

  const removed = db
    .prepare('DELETE FROM suggestion_votes WHERE suggestion_id = ? AND user_id = ?')
    .run(suggestion.id, req.user.id).changes > 0;
  if (!removed) {
    db.prepare('INSERT INTO suggestion_votes (suggestion_id, user_id) VALUES (?, ?)').run(suggestion.id, req.user.id);
  }

  const { count } = db
    .prepare('SELECT COUNT(*) AS count FROM suggestion_votes WHERE suggestion_id = ?')
    .get(suggestion.id);
  return res.json({ suggestionId: suggestion.id, upvoted: !removed, upvotes: count });
});

module.exports = router;
