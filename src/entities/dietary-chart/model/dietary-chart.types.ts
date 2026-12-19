// The dietary chart: the BMI, targets, meal plan and guidance the server made for one day. It is its own feature, separate from the calorie tracker.

export interface DietaryMealItem {
  food: string;
  portion: string;
}

export interface DietaryMealSlot {
  slot: string;
  time: string;
  note?: string;
  items: DietaryMealItem[];
}

export interface DietaryChartData {
  bmi?: number | null;
  bmi_band?: string;
  bmi_label?: string;
  goal?: string;
  diet_type?: string;
  focus?: string | null;
  summary?: string;
  targets?: {
    calories_min: number;
    calories_max: number;
    protein_g_min: number;
    protein_g_max: number;
    water_litres_min: number;
    water_litres_max: number;
  };
  healthy_weight_kg?: { min: number; max: number };
  meal_plan?: DietaryMealSlot[];
  eat_more?: string[];
  limit?: string[];
  habits?: string[];
  improve?: string[];
  weekly_tip?: string;
  see_a_professional?: string;
  disclaimer?: string;
  // Another option for a meal, keyed by the meal's slot name. Made on request; the first option in meal_plan stays as it is.
  alternatives?: Record<string, { items: DietaryMealItem[]; note: string; source?: 'ai' | 'fridge'; made_at?: string; previous?: { items: DietaryMealItem[]; note: string; source?: 'ai' | 'fridge'; made_at?: string }[] }>;
  alternatives_used?: number;
  // The times the chart was worked around, and the India day it is for.
  meal_times?: { breakfast: string; lunch: string; dinner: string };
  day?: string;
}

export interface DietaryChartResponse {
  id: string;
  created_at: string;
  goal: string;
  diet_type: string;
  chart: DietaryChartData;
}

// One day of the chart history: the newest chart made that day (India time). `day` is YYYY-MM-DD.
export interface DietaryChartHistoryItem {
  id: string;
  day: string;
  created_at: string;
  goal: string;
  diet_type: string;
  bmi: number;
  bmi_category: string;
  calories_min: number | null;
  calories_max: number | null;
  summary: string;
}
