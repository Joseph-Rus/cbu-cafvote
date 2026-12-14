const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { db, parseJsonArray, DIETARY_TAGS, MEAL_PERIODS } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { asString, cleanText, isValidEmail, parseDietaryList } = require('../middleware/validate');

const router = express.Router();

// slows down password guessing on login and sign up
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many tries. Wait a few minutes and try again.' })
});

function loadUserById(id) {
  const user = db
    .prepare('SELECT id, email, display_name, role, dietary_prefs, apply_prefs_default FROM users WHERE id = ?')
    .get(id);
  if (!user) return null;
  return {
    ...user,
    dietary_prefs: parseJsonArray(user.dietary_prefs),
    apply_prefs_default: Boolean(user.apply_prefs_default)
  };
}

function checkPassword(password, confirm) {
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password can be at most 128 characters.';
  if (password !== confirm) return "Passwords don't match.";
  return null;
}

function signIn(req, res, next, userId, status = 200) {
  // a fresh session id on sign in so an old cookie can't ride along (session fixation)
  req.session.regenerate((err) => {
    if (err) return next(err);
    const csrfToken = crypto.randomBytes(24).toString('hex');
    req.session.userId = userId;
    req.session.csrfToken = csrfToken;
    req.session.save((saveErr) => {
      if (saveErr) return next(saveErr);
      return res.status(status).json({ user: loadUserById(userId), csrfToken });
    });
  });
}

router.get('/api/me', (req, res) => {
  return res.json({
    csrfToken: req.session.csrfToken,
    user: req.user || null,
    dietaryTags: DIETARY_TAGS,
    mealPeriods: MEAL_PERIODS
  });
});

router.post('/api/auth/login', authLimiter, (req, res, next) => {
  const email = asString(req.body.email).trim().toLowerCase();
  const password = asString(req.body.password);

  const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(400).json({ error: 'Wrong email or password.' });
  }
  return signIn(req, res, next, user.id, 200);
});

router.post('/api/auth/register', authLimiter, (req, res, next) => {
  const email = asString(req.body.email).trim().toLowerCase();
  const displayName = cleanText(req.body.display_name, 60);
  const password = asString(req.body.password);
  const passwordError = checkPassword(password, asString(req.body.confirm_password));

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (displayName.length < 2) {
    return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
  }
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'There is already an account with that email. Try signing in.' });
  }

  const result = db
    .prepare('INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)')
    .run(email, bcrypt.hashSync(password, 10), displayName);
  return signIn(req, res, next, Number(result.lastInsertRowid), 201);
});

router.post('/api/auth/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('cafvote.sid');
    return res.json({ ok: true });
  });
});

router.patch('/api/profile', requireAuth, (req, res) => {
  const displayName = cleanText(req.body.display_name, 60);
  if (displayName.length < 2) {
    return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
  }

  const prefs = parseDietaryList(req.body.dietary_prefs);
  db.prepare('UPDATE users SET display_name = ?, dietary_prefs = ?, apply_prefs_default = ? WHERE id = ?').run(
    displayName,
    JSON.stringify(prefs),
    req.body.apply_prefs_default ? 1 : 0,
    req.user.id
  );
  return res.json({ user: loadUserById(req.user.id) });
});

router.patch('/api/profile/password', requireAuth, (req, res) => {
  const newPassword = asString(req.body.new_password);
  const passwordError = checkPassword(newPassword, asString(req.body.confirm_password));
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(asString(req.body.current_password), row.password_hash)) {
    return res.status(400).json({ error: 'Your current password is wrong.' });
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
  return res.json({ ok: true });
});

module.exports = router;
