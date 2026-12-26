// The goals, diet types and focus the quiz offers. They match the values the server accepts (reovita-service dietary-targets.ts).
export type DietaryGoal = 'lose_weight' | 'stay_healthy' | 'build_muscle';
export type DietType = 'vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan' | 'jain';
export type DietFocus = 'eat_healthier' | 'more_energy' | 'stay_consistent' | 'feel_better_about_body';

export interface DietaryPlanInput {
  goal: DietaryGoal;
  diet_type: DietType;
  focus?: DietFocus;
}

// The answers the current plan was made from. focus is null for plans made before it was saved.
export interface DietaryPlanAnswers {
  goal: DietaryGoal;
  diet_type: DietType;
  focus: DietFocus | null;
}

// Daily amounts: calories in kcal, the rest in grams.
export interface MacroTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface CalorieMeal extends MacroTotals {
  id: string;
  dish_name: string;
  created_at: string;
}

// The calorie plan: the answers and the daily targets worked out from them. Null from the server until a plan is saved.
export interface CaloriePlan {
  goal: DietaryGoal;
  diet_type: DietType;
  focus: DietFocus | null;
  targets: {
    calories_min: number;
    calories_max: number;
    protein_g_min: number;
    protein_g_max: number;
  };
  created_at: string;
}

// One day of the tracker. target is null until the person has a plan (the quiz), and left is null with it.
export interface CalorieDay {
  date: string;
  target: MacroTotals | null;
  eaten: MacroTotals;
  left: MacroTotals | null;
  meals: CalorieMeal[];
  suggestion: string | null;
}
