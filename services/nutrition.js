const { db } = require('../db');

const USDA_SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';

// USDA nutrient numbers, energy uses a different number depending on the food's data type
const NUTRIENTS = {
  calories: ['208', '957', '958'],
  protein_g: ['203'],
  carbs_g: ['205'],
  fat_g: ['204'],
  fiber_g: ['291']
};

function nutrientValue(food, numbers) {
  const match = food.foodNutrients.find((n) => numbers.includes(String(n.nutrientNumber)));
  return match ? Math.round(match.value * 10) / 10 : null;
}

async function searchUsda(dishName) {
  const params = new URLSearchParams({
    api_key: process.env.USDA_API_KEY || 'DEMO_KEY',
    query: dishName,
    pageSize: '1'
  });
  const res = await fetch(`${USDA_SEARCH_URL}?${params}`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    return null;
  }
  const data = await res.json();
  const food = data.foods?.[0];
  return food?.foodNutrients ? food : null;
}

// returns null when USDA can't be reached or has no match, and keeps whatever was cached before
async function lookupNutrition(dish) {
  let food;
  try {
    food = await searchUsda(dish.name);
  } catch {
    // offline, timed out, or rate limited with a non json reply
    return null;
  }
  if (!food) {
    return null;
  }

  const calories = nutrientValue(food, NUTRIENTS.calories);
  const nutrition = {
    calories: calories === null ? null : Math.round(calories),
    protein_g: nutrientValue(food, NUTRIENTS.protein_g),
    carbs_g: nutrientValue(food, NUTRIENTS.carbs_g),
    fat_g: nutrientValue(food, NUTRIENTS.fat_g),
    fiber_g: nutrientValue(food, NUTRIENTS.fiber_g),
    // search results are always per 100 g, even for branded foods with their own serving size
    serving_size: '100 g',
    matched_name: String(food.description).slice(0, 160)
  };

  db.prepare(`
    INSERT INTO dish_nutrition (dish_id, calories, protein_g, carbs_g, fat_g, fiber_g, serving_size, matched_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (dish_id) DO UPDATE SET
      calories = excluded.calories,
      protein_g = excluded.protein_g,
      carbs_g = excluded.carbs_g,
      fat_g = excluded.fat_g,
      fiber_g = excluded.fiber_g,
      serving_size = excluded.serving_size,
      matched_name = excluded.matched_name,
      fetched_at = datetime('now')
  `).run(
    dish.id,
    nutrition.calories,
    nutrition.protein_g,
    nutrition.carbs_g,
    nutrition.fat_g,
    nutrition.fiber_g,
    nutrition.serving_size,
    nutrition.matched_name
  );
  return nutrition;
}

module.exports = { lookupNutrition };
