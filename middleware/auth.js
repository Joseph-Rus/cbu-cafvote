const crypto = require('crypto');
const { db, parseJsonArray } = require('../db');

function loadUser(req, res, next) {
  // every session gets a token so signed-out login and signup requests can pass csrf too
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(24).toString('hex');
  }

  req.user = null;
  if (req.session.userId) {
    const user = db
      .prepare('SELECT id, email, display_name, role, dietary_prefs, apply_prefs_default FROM users WHERE id = ?')
      .get(req.session.userId);
    if (user) {
      user.dietary_prefs = parseJsonArray(user.dietary_prefs);
      user.apply_prefs_default = Boolean(user.apply_prefs_default);
      req.user = user;
    } else {
      // the account was deleted while they were signed in
      delete req.session.userId;
    }
  }
  next();
}

function verifyCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const headerToken = req.get('x-csrf-token');
  const bodyToken = typeof req.body?._csrf === 'string' ? req.body._csrf : '';
  const token = typeof headerToken === 'string' && headerToken ? headerToken : bodyToken;

  if (!token || token !== req.session.csrfToken) {
    return res.status(403).json({ error: 'Invalid or expired security token. Refresh and try again.' });
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Please sign in first.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Please sign in first.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only dining staff can access the admin panel.' });
  }
  next();
}

module.exports = {
  loadUser,
  verifyCsrf,
  requireAuth,
  requireAdmin
};
