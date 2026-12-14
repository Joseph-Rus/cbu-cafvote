const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parsePositiveInt } = require('../middleware/validate');
const { lookupNutrition } = require('../services/nutrition');

const router = express.Router();

// the USDA key stays on the server, the browser only ever talks to this route
router.post('/api/dishes/:id/nutrition', requireAuth, async (req, res, next) => {
  try {
    const dish = db.prepare('SELECT id, name FROM dishes WHERE id = ?').get(parsePositiveInt(req.params.id));
    if (!dish) {
      return res.status(404).json({ error: "That dish doesn't exist." });
    }

    const found = await lookupNutrition(dish);
    if (!found) {
      return res.status(502).json({ error: "Couldn't get nutrition from USDA right now. Try again in a bit." });
    }

    const nutrition = db.prepare('SELECT * FROM dish_nutrition WHERE dish_id = ?').get(dish.id) || found;
    return res.json({ nutrition });
  } catch (err) {
    // express 4 doesn't catch errors thrown in async handlers on its own
    return next(err);
  }
});

module.exports = router;
