export interface User {
  id: number;
  email: string;
  display_name: string;
  role: 'student' | 'admin';
  dietary_prefs: string[];
  apply_prefs_default: boolean;
}

export interface Location {
  id: number;
  slug: string;
  name: string;
  short_name: string;
  building: string;
  hours: string;
  description: string;
}

export interface Dish {
  id: number;
  location_id: number;
  location_slug: string;
  location_name: string;
  location_short_name: string;
  name: string;
  description: string;
  station: string;
  meal_period: string;
  dietary_tags: string[];
  allergens: string[];
  is_active: boolean;
  upvotes: number;
  downvotes: number;
  net_votes: number;
  avg_rating: number | null;
  review_count: number;
  approval_pct: number | null;
  user_vote: -1 | 0 | 1;
  is_favorite: boolean;
}

export interface Nutrition {
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  serving_size: string;
  matched_name: string;
  fetched_at?: string;
}

export interface Review {
  id: number;
  user_id: number;
  dish_id: number;
  author_name: string;
  dish_name?: string;
  location_short_name?: string;
  rating: number;
  comment: string;
  flagged: boolean;
  created_at: string;
  updated_at?: string;
}

export interface RatingRow {
  stars: number;
  count: number;
  pct: number;
}

export interface PollOption {
  id: number;
  label: string;
  votes: number;
  pct: number;
}

export interface Poll {
  id: number;
  title: string;
  description: string;
  location_id: number | null;
  location_short_name: string | null;
  is_open: boolean;
  total_votes: number;
  user_option_id: number | null;
  options: PollOption[];
}

export interface Suggestion {
  id: number;
  user_id: number;
  location_id: number;
  location_short_name: string;
  author_name: string;
  dish_name: string;
  meal_period: string;
  reason: string;
  status: 'open' | 'approved' | 'declined';
  upvotes: number;
  user_upvoted?: boolean;
  created_at: string;
}

export interface LocationStat {
  name: string;
  dish_count: number;
  active_dish_count: number;
  upvotes: number;
  downvotes: number;
  total_votes: number;
  approval_pct: number | null;
  review_count: number;
  avg_rating: number | null;
  top_dish_name: string | null;
  bottom_dish_name: string | null;
}

export interface MenuFilters {
  location: string;
  meal: string;
  q: string;
  dietary: string[];
  station: string;
  sort: string;
  showInactive: boolean;
  usingPrefs: boolean;
}
