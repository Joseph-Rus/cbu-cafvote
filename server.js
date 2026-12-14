require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { loadUser, verifyCsrf } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const menuRoutes = require('./routes/menu');
const votingRoutes = require('./routes/voting');
const nutritionRoutes = require('./routes/nutrition');
const adminRoutes = require('./routes/admin');

// with the fallback secret anyone could forge a session cookie, so don't boot without a real one
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  throw new Error('Set SESSION_SECRET before running in production.');
}

const app = express();

// Render and Railway sit behind a proxy, this lets secure cookies work over their https
app.set('trust proxy', 1);

// everything is served from this site, no inline scripts or styles
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
      }
    }
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    name: 'cafvote.sid',
    secret: process.env.SESSION_SECRET || 'dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

app.use(loadUser);
app.use(verifyCsrf);

app.use(authRoutes);
app.use(menuRoutes);
app.use(votingRoutes);
app.use(nutritionRoutes);
app.use(adminRoutes);

app.use('/api', (req, res) => {
  return res.status(404).json({ error: 'Not found.' });
});

const frontendDist = path.join(__dirname, 'frontend', 'dist');
const frontendIndex = path.join(frontendDist, 'index.html');
if (fs.existsSync(frontendIndex)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    return res.sendFile(frontendIndex);
  });
}

app.use((req, res) => {
  return res.status(404).json({ error: 'Not found.' });
});

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  return res.status(500).json({ error: 'Something broke on our end. Try again in a moment.' });
});

const PORT = Number.parseInt(process.env.PORT, 10) || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CafVote running on http://localhost:${PORT}`);
  });
}

module.exports = app;
