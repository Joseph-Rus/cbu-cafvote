require('dotenv').config();
const bcrypt = require('bcryptjs');
const { db, initDb } = require('./db');

function seed() {
  // drop and recreate instead of DELETE so an older database also picks up schema changes
  db.exec(`
    DROP TABLE IF EXISTS dish_nutrition;
    DROP TABLE IF EXISTS suggestion_votes;
    DROP TABLE IF EXISTS suggestions;
    DROP TABLE IF EXISTS poll_votes;
    DROP TABLE IF EXISTS poll_options;
    DROP TABLE IF EXISTS polls;
    DROP TABLE IF EXISTS reviews;
    DROP TABLE IF EXISTS favorites;
    DROP TABLE IF EXISTS dish_votes;
    DROP TABLE IF EXISTS dishes;
    DROP TABLE IF EXISTS locations;
    DROP TABLE IF EXISTS users;
  `);
  initDb();

  const insertUser = db.prepare(`
    INSERT INTO users (email, password_hash, display_name, role, dietary_prefs, apply_prefs_default)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const studentPass = bcrypt.hashSync('student123', 10);
  const adminPass = bcrypt.hashSync('admin123', 10);

  const users = [
    ['admin@calbaptist.edu', adminPass, 'Dining Admin', 'admin', '[]', 0],
    ['joey@calbaptist.edu', studentPass, 'Joey Russell', 'student', JSON.stringify(['High-Protein']), 0],
    ['maya@calbaptist.edu', studentPass, 'Maya Lin', 'student', JSON.stringify(['Vegetarian', 'Dairy-Free']), 1],
    ['carlos@calbaptist.edu', studentPass, 'Carlos Mendez', 'student', JSON.stringify(['Gluten-Free']), 0],
    ['hannah@calbaptist.edu', studentPass, 'Hannah Park', 'student', '[]', 0]
  ];

  const userIds = users.map((u) => Number(insertUser.run(...u).lastInsertRowid));
  const [adminId, joeyId, mayaId, carlosId, hannahId] = userIds;

  const insertLocation = db.prepare(`
    INSERT INTO locations (slug, name, short_name, building, hours, description)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const locations = [
    [
      'adc',
      'Alumni Dining Commons',
      'ADC',
      'Central Campus',
      '7:00 AM – 8:00 PM',
      'Main all-you-care-to-eat dining hall with rotating grill, pasta, homestyle, and salad stations.'
    ],
    [
      'el-monte',
      'El Monte Grill',
      'El Monte',
      'Student Rec Center',
      '10:30 AM – 9:00 PM',
      'Fresh Mexican grill serving burritos, bowls, street tacos, and house salsa bar.'
    ],
    [
      'foodology',
      'Foodology',
      'Foodology',
      'Yeager Center',
      '11:00 AM – 7:30 PM',
      'Build-your-own grain bowls, toasted flatbreads, and crisp seasonal salads.'
    ],
    [
      'briscos',
      "Brisco's",
      "Brisco's",
      'Village Area',
      '11:00 AM – 10:00 PM',
      'Classic campus grill for burgers, chicken tenders, seasoned fries, and late-night bites.'
    ],
    [
      'magnolia',
      'Magnolia Crossing',
      'Magnolia',
      'Magnolia Ave',
      '10:00 AM – 8:00 PM',
      'Paninis, carved sandwiches, hot soups, and grab-and-go snacks.'
    ],
    [
      'wandas',
      "Wanda's Café",
      "Wanda's",
      'Annie Gabriel Library',
      '7:30 AM – 9:00 PM',
      'Espresso bar, iced matcha, breakfast pastries, and quick study fuel.'
    ]
  ];

  const locMap = {};
  for (const loc of locations) {
    const id = Number(insertLocation.run(...loc).lastInsertRowid);
    locMap[loc[0]] = id;
  }

  const insertDish = db.prepare(`
    INSERT INTO dishes (location_id, name, description, station, meal_period, dietary_tags, allergens, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const dishes = [
    // ADC
    [locMap.adc, 'Belgian Waffle & Berry Bar', 'Crisp house-made waffles topped with fresh strawberries, blueberries, and warm syrup.', 'Bakery & Griddle', 'Breakfast', ['Vegetarian'], ['Wheat', 'Eggs', 'Dairy'], 1],
    [locMap.adc, 'Spinach & Feta Egg White Scramble', 'Fluffy egg whites folded with baby spinach, diced tomatoes, and crumbled feta.', 'Omelet Line', 'Breakfast', ['Vegetarian', 'Gluten-Free', 'High-Protein'], ['Eggs', 'Dairy'], 1],
    [locMap.adc, 'Crispy Honey Garlic Chicken', 'Wok-tossed chicken bites glazed in sweet soy-garlic sauce over steamed jasmine rice.', 'Global Kitchen', 'Lunch', ['Dairy-Free', 'High-Protein'], ['Soy', 'Wheat'], 1],
    [locMap.adc, 'Roasted Garlic Tri-Tip Carving', 'Slow-roasted California tri-tip sliced to order with rosemary jus and roasted potatoes.', 'Homestyle Carving', 'Dinner', ['Gluten-Free', 'Dairy-Free', 'High-Protein'], [], 1],
    [locMap.adc, 'Creamy Pesto Tortellini', 'Cheese tortellini tossed in basil pesto cream with blistered cherry tomatoes.', 'Pasta Station', 'Dinner', ['Vegetarian'], ['Wheat', 'Dairy', 'Eggs'], 1],
    [locMap.adc, 'Southwest Black Bean & Quinoa Bowl', 'Seasoned quinoa, black beans, roasted corn, pico de gallo, and cilantro lime dressing.', 'Plant Forward', 'Lunch', ['Vegan', 'Vegetarian', 'Dairy-Free', 'Gluten-Free'], [], 1],
    [locMap.adc, 'Lemon Pepper Baked Salmon', 'Oven-baked Atlantic salmon fillet with lemon herb butter and steamed broccoli.', 'Chef Showcase', 'Dinner', ['Gluten-Free', 'High-Protein'], ['Fish', 'Dairy'], 0],

    // El Monte Grill
    [locMap['el-monte'], 'Carne Asada Street Tacos', 'Three warm corn tortillas filled with grilled steak, white onion, cilantro, and salsa verde.', 'Taqueria', 'Lunch', ['Gluten-Free', 'Dairy-Free', 'High-Protein'], [], 1],
    [locMap['el-monte'], 'Pollo Asado Burrito Bowl', 'Cilantro lime rice, marinated grilled chicken, black beans, guacamole, and fire-roasted salsa.', 'Bowl Line', 'Dinner', ['Gluten-Free', 'Dairy-Free', 'High-Protein', 'Halal'], [], 1],
    [locMap['el-monte'], 'Breakfast Chorizo & Egg Burrito', 'Scrambled eggs, spiced soyrizo or pork chorizo, crispy hash browns, and cheddar in a flour tortilla.', 'Morning Grill', 'Breakfast', ['High-Protein'], ['Wheat', 'Eggs', 'Dairy'], 1],
    [locMap['el-monte'], 'Roasted Veggie Fajita Quesadilla', 'Charred bell peppers, onions, mushrooms, and melted Monterey Jack pressed until crisp.', 'Plancha', 'Lunch', ['Vegetarian'], ['Wheat', 'Dairy'], 1],

    // Foodology
    [locMap.foodology, 'Mediterranean Falafel Grain Bowl', 'Herb falafel over farro and greens with hummus, cucumber salad, and lemon tahini.', 'Harvest Bowls', 'Lunch', ['Vegan', 'Vegetarian', 'Dairy-Free'], ['Wheat', 'Sesame'], 1],
    [locMap.foodology, 'Margherita Sourdough Flatbread', 'Stone-baked flatbread topped with crushed San Marzano tomatoes, fresh mozzarella, and basil.', 'Hearth Oven', 'Dinner', ['Vegetarian'], ['Wheat', 'Dairy'], 1],
    [locMap.foodology, 'Chipotle Chicken Avocado Salad', 'Chopped romaine, grilled chicken breast, avocado, roasted pepitas, and chipotle vinaigrette.', 'Salad Lab', 'Lunch', ['Gluten-Free', 'Dairy-Free', 'High-Protein'], [], 1],

    // Brisco's
    [locMap.briscos, 'Lancer Double Smash Burger', 'Two seared beef patties, melted American cheese, grilled onions, pickles, and house sauce on brioche.', 'Flat Top', 'Dinner', ['High-Protein'], ['Wheat', 'Dairy', 'Eggs'], 1],
    [locMap.briscos, 'Crispy Chicken Tenders & Fries', 'Hand-breaded buttermilk chicken tenders served with seasoned crinkle fries and ranch.', 'Fryer Line', 'All Day', ['High-Protein'], ['Wheat', 'Dairy', 'Eggs'], 1],
    [locMap.briscos, 'Spicy Black Bean Garden Burger', 'Char-grilled black bean patty with pepper jack, lettuce, tomato, and chipotle mayo.', 'Flat Top', 'Lunch', ['Vegetarian'], ['Wheat', 'Dairy', 'Soy'], 1],

    // Magnolia Crossing
    [locMap.magnolia, 'Turkey Avocado Club Panini', 'Smoked turkey breast, ripe avocado, crisp bacon, provolone, and herb aioli pressed on ciabatta.', 'Panini Press', 'Lunch', ['High-Protein'], ['Wheat', 'Dairy', 'Eggs'], 1],
    [locMap.magnolia, 'Tomato Basil Bisque & Grilled Cheese', 'Velvety roasted tomato soup paired with a toasted sourdough cheddar sandwich.', 'Soup & Sandwich', 'Dinner', ['Vegetarian'], ['Wheat', 'Dairy'], 1],

    // Wanda's Cafe
    [locMap.wandas, 'Iced Honey Oat Shaken Espresso', 'Double shot of espresso shaken with wildflower honey, cinnamon, and creamy oat milk.', 'Espresso Bar', 'All Day', ['Vegetarian', 'Dairy-Free'], [], 1],
    [locMap.wandas, 'Warm Blueberry Streusel Muffin', 'House-baked buttermilk muffin packed with wild blueberries and cinnamon sugar crumble.', 'Pastry Case', 'Breakfast', ['Vegetarian'], ['Wheat', 'Eggs', 'Dairy'], 1],
    [locMap.wandas, 'Matcha Green Tea Latte', 'Ceremonial-grade matcha whisked smooth with your choice of steamed or iced plant milk.', 'Tea Bar', 'All Day', ['Vegan', 'Vegetarian', 'Dairy-Free', 'Gluten-Free'], [], 1]
  ];

  const dishIds = dishes.map((d) =>
    Number(insertDish.run(d[0], d[1], d[2], d[3], d[4], JSON.stringify(d[5]), JSON.stringify(d[6]), d[7]).lastInsertRowid)
  );

  // spread votes around so the leaderboard has winners and losers
  const insertVote = db.prepare('INSERT INTO dish_votes (user_id, dish_id, value) VALUES (?, ?, ?)');
  const seedVotes = [
    [joeyId, dishIds[3], 1], [mayaId, dishIds[3], 1], [carlosId, dishIds[3], 1], [hannahId, dishIds[3], 1],
    [joeyId, dishIds[2], 1], [carlosId, dishIds[2], 1], [hannahId, dishIds[2], 1],
    [joeyId, dishIds[7], 1], [carlosId, dishIds[7], 1], [hannahId, dishIds[7], 1],
    [joeyId, dishIds[8], 1], [carlosId, dishIds[8], 1],
    [joeyId, dishIds[14], 1], [hannahId, dishIds[14], 1], [carlosId, dishIds[14], 1],
    [mayaId, dishIds[11], 1], [hannahId, dishIds[11], 1],
    [mayaId, dishIds[19], 1], [hannahId, dishIds[19], 1], [joeyId, dishIds[19], 1],
    [mayaId, dishIds[4], 1], [joeyId, dishIds[4], -1], [carlosId, dishIds[4], -1],
    [joeyId, dishIds[16], -1], [carlosId, dishIds[16], -1], [hannahId, dishIds[16], -1],
    [joeyId, dishIds[15], 1], [hannahId, dishIds[15], 1],
    [mayaId, dishIds[0], 1], [hannahId, dishIds[0], 1],
    [mayaId, dishIds[5], 1], [carlosId, dishIds[5], 1],
    [joeyId, dishIds[17], 1], [hannahId, dishIds[17], -1]
  ];
  for (const v of seedVotes) {
    insertVote.run(...v);
  }

  const insertFav = db.prepare('INSERT INTO favorites (user_id, dish_id) VALUES (?, ?)');
  [
    [joeyId, dishIds[3]],
    [joeyId, dishIds[7]],
    [joeyId, dishIds[6]], // off menu dish so the watchlist shows both sections
    [mayaId, dishIds[11]],
    [mayaId, dishIds[19]]
  ].forEach((f) => insertFav.run(...f));

  // reviews, one is flagged so the moderation tab has something in it
  const insertReview = db.prepare('INSERT INTO reviews (user_id, dish_id, rating, comment, flagged) VALUES (?, ?, ?, ?, ?)');
  [
    [joeyId, dishIds[3], 5, 'Best dinner at ADC all semester. Get there around 5:30 before the line wraps around.', 0],
    [carlosId, dishIds[3], 5, 'Super tender and actually gluten-free without feeling like an afterthought.', 0],
    [hannahId, dishIds[2], 4, 'Crispy even late into lunch rush. Sauce is a little sweet but great with rice.', 0],
    [joeyId, dishIds[7], 5, 'Salsa verde makes these tacos. Easily my go-to after lifting at the rec.', 0],
    [mayaId, dishIds[11], 5, 'Fresh hummus and warm falafel, finally a solid vegan lunch option on campus.', 0],
    [joeyId, dishIds[14], 4, 'Good sear on the patties and the fries stay hot. Worth the wait at Briscos.', 0],
    [carlosId, dishIds[16], 2, 'Patty was pretty dry today and fell apart halfway through eating.', 0],
    [hannahId, dishIds[19], 5, 'Way better than waiting in a long line off campus before an 8am.', 0],
    [hannahId, dishIds[4], 2, 'Sauce was lukewarm by 6:45pm, needed more basil flavor.', 1]
  ].forEach((r) => insertReview.run(...r));

  const insertPoll = db.prepare('INSERT INTO polls (title, description, location_id, is_open, created_by) VALUES (?, ?, ?, ?, ?)');
  const insertOption = db.prepare('INSERT INTO poll_options (poll_id, label) VALUES (?, ?)');
  const insertPollVote = db.prepare('INSERT INTO poll_votes (poll_id, option_id, user_id) VALUES (?, ?, ?)');

  const poll1Id = Number(insertPoll.run(
    "Friday Night ADC Chef's Special",
    'Pick which signature entrée you want Provider to feature at the ADC carving and showcase line this Friday.',
    locMap.adc,
    1,
    adminId
  ).lastInsertRowid);
  const p1o1 = Number(insertOption.run(poll1Id, 'Roasted Garlic Tri-Tip & Loaded Baked Potato').lastInsertRowid);
  const p1o2 = Number(insertOption.run(poll1Id, 'Korean BBQ Beef Bowls with Kimchi').lastInsertRowid);
  const p1o3 = Number(insertOption.run(poll1Id, 'Chicken Alfredo & Garlic Knots').lastInsertRowid);
  insertPollVote.run(poll1Id, p1o1, carlosId);
  insertPollVote.run(poll1Id, p1o2, mayaId);
  insertPollVote.run(poll1Id, p1o2, hannahId);

  const poll2Id = Number(insertPoll.run(
    "Wanda's Finals Week Drink Special",
    'Which seasonal iced drink should stay on the menu all week during finals?',
    locMap.wandas,
    1,
    adminId
  ).lastInsertRowid);
  const p2o1 = Number(insertOption.run(poll2Id, 'Iced Brown Sugar Shaken Espresso').lastInsertRowid);
  const p2o2 = Number(insertOption.run(poll2Id, 'Strawberry Matcha Oat Latte').lastInsertRowid);
  const p2o3 = Number(insertOption.run(poll2Id, 'Chai Cold Brew Float').lastInsertRowid);
  insertPollVote.run(poll2Id, p2o2, mayaId);
  insertPollVote.run(poll2Id, p2o1, hannahId);

  const poll3Id = Number(insertPoll.run(
    "Last Week's El Monte Salsa Pick",
    'Students voted on which extra salsa to keep stocked at the El Monte salsa bar.',
    locMap['el-monte'],
    0,
    adminId
  ).lastInsertRowid);
  const p3o1 = Number(insertOption.run(poll3Id, 'Roasted Habanero Mango').lastInsertRowid);
  const p3o2 = Number(insertOption.run(poll3Id, 'Creamy Avocado Tomatillo').lastInsertRowid);
  insertPollVote.run(poll3Id, p3o2, joeyId);
  insertPollVote.run(poll3Id, p3o2, mayaId);
  insertPollVote.run(poll3Id, p3o1, carlosId);

  const insertSugg = db.prepare(`
    INSERT INTO suggestions (user_id, location_id, dish_name, meal_period, reason, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertSuggVote = db.prepare('INSERT INTO suggestion_votes (suggestion_id, user_id) VALUES (?, ?)');

  const s1 = Number(insertSugg.run(joeyId, locMap.adc, 'Orange Chicken & Chow Mein', 'Dinner', 'Always sells out fast whenever it shows up. Would love it at least once a week.', 'open').lastInsertRowid);
  const s2 = Number(insertSugg.run(mayaId, locMap.foodology, 'Spicy Tofu Bahn Mi Bowl', 'Lunch', 'More high-protein dairy-free options at Foodology would be awesome.', 'open').lastInsertRowid);
  const s3 = Number(insertSugg.run(carlosId, locMap.briscos, 'Sweet Potato Waffle Fries', 'All Day', 'Great gluten-friendly side option alongside the burgers.', 'approved').lastInsertRowid);
  const s4 = Number(insertSugg.run(hannahId, locMap.wandas, 'Avocado Toast on Sourdough', 'Breakfast', 'Quick breakfast option right by the library before morning classes.', 'open').lastInsertRowid);

  [
    [s1, joeyId], [s1, carlosId], [s1, hannahId],
    [s2, mayaId], [s2, hannahId],
    [s3, carlosId], [s3, joeyId], [s3, mayaId],
    [s4, hannahId], [s4, mayaId]
  ].forEach((sv) => insertSuggVote.run(...sv));

  console.log('Seeded cafvote database successfully.');
  console.log('Demo Student: joey@calbaptist.edu / student123');
  console.log('Demo Admin:   admin@calbaptist.edu / admin123');
}

if (require.main === module) {
  seed();
}

module.exports = { seed };
