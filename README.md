# CafVote

Campus dining menu browser and student voting web app for California Baptist University (ADC, El Monte Grill, Foodology, Brisco's, Magnolia Crossing, and Wanda's Cafe).

- `server.js`, `routes/`, `services/`, `middleware/` - Node.js + Express REST API (`/api/*`) + SQLite (`node:sqlite`)
- `frontend/` - React + TypeScript + Vite

## Setup

Requires Node.js 22.13+.

```bash
npm install
npm --prefix frontend install
cp .env.example .env
npm run seed
```

Set `SESSION_SECRET` in `.env` and optionally replace `USDA_API_KEY=DEMO_KEY` with a free personal key from https://fdc.nal.usda.gov/api-key-signup/.

### Running in dev (two terminals)

```bash
# Terminal 1 (Express API on port 3000)
npm run dev

# Terminal 2 (Vite dev server on port 5173, proxies /api to port 3000)
cd frontend && npm run dev
```

### Running as a single built server

```bash
npm run build
npm start
```

Then open http://localhost:3000.

## Demo accounts

- Student: `joey@calbaptist.edu` / `student123`
- Student (saved dietary filters): `maya@calbaptist.edu` / `student123`
- Admin: `admin@calbaptist.edu` / `admin123`

## Features

1. Student registration and login (bcrypt password hashing, httpOnly sessions, rate limiting)
2. Profile editing, saved dietary preferences (with default filter option), and password changes
3. Role-based access control separating student routes and admin routes on the server
4. Daily campus menus organized by dining location and meal period
5. Keyword search, dietary tag filters, station filtering, off-menu toggle, and sorting
6. Dish detail pages with station info, dietary/allergen tags, ratings, and reviews
7. Personal watchlist tracking saved dishes currently on or off the menu
8. Upvote and downvote controls (one vote per student per dish with live counts)
9. Top student picks and needs-work leaderboard filtered by location and meal
10. Campus dish battle polls with single-vote enforcement and live result bars
11. 1-5 star reviews with inline editing, delete confirmation, and reporting
12. Bring-it-back dish suggestions with duplicate checks and community upvoting
13. Server-side USDA FoodData Central nutrition lookup (API key kept in `.env`) and SQLite caching
14. Admin dashboard for managing dishes, polls, suggestions, and flagged reviews
15. Per-location vote/rating analytics and CSV export (`/api/admin/export.csv`)
