// Estimates biological age from the details a user enters in onboarding.
//
// This is a simple, transparent lifestyle and body-measure adjustment on top of chronological age.
// It is an estimate for the user's own tracking. It is not a medical measurement and uses no lab results.
// Each factor's years are fixed here so the card can explain what moved the number.

export interface BiologicalAgeInput {
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  sleepHours: number | null;
  stress: number | null;
  smoking: string | null;
  alcohol: string | null;
  exercise: string | null;
  activityLevel: string | null;
}

export interface BiologicalAgeFactor {
  label: string;
  // Positive values add years (older), negative values take years off (younger).
  years: number;
}

export interface BiologicalAgeResult {
  chronologicalAge: number;
  biologicalAge: number;
  // biologicalAge minus chronologicalAge.
  difference: number;
  factors: BiologicalAgeFactor[];
  // How many of the nine details were entered.
  detailsUsed: number;
  detailsTotal: 9;
  // The names of the details not entered yet, in the order they are asked.
  missingDetails: string[];
}

const MAX_ADJUSTMENT = 8;
const MIN_ADJUSTMENT = -3;
const DETAILS_TOTAL = 9 as const;

function bmiFactor(heightCm: number | null, weightKg: number | null): BiologicalAgeFactor | null {
  if (!(heightCm && heightCm > 0) || !(weightKg && weightKg > 0)) return null;
  const m = heightCm / 100;
  const bmi = weightKg / (m * m);
  if (bmi < 18.5) return { label: 'Weight below the usual range', years: 0.5 };
  if (bmi < 25) return null;
  if (bmi < 30) return { label: 'Weight above the usual range', years: 0.75 };
  return { label: 'Weight well above the usual range', years: 1.5 };
}

function sleepFactor(hours: number | null): BiologicalAgeFactor | null {
  if (hours == null) return null;
  if (hours >= 7 && hours <= 8) return null;
  if (hours < 6 || hours > 9) return { label: 'Sleep outside 6 to 9 hours', years: 0.75 };
  return { label: 'Sleep a little outside 7 to 8 hours', years: 0.25 };
}

function stressFactor(stress: number | null): BiologicalAgeFactor | null {
  if (stress == null) return null;
  if (stress <= 2) return stress === 1 || stress === 2 ? { label: 'Low stress', years: -0.25 } : null;
  if (stress === 3) return null;
  if (stress === 4) return { label: 'Higher stress', years: 0.5 };
  return { label: 'High stress', years: 1 };
}

function smokingFactor(smoking: string | null): BiologicalAgeFactor | null {
  if (smoking === 'current') return { label: 'Current smoker', years: 2 };
  if (smoking === 'former') return { label: 'Former smoker', years: 0.5 };
  return null;
}

function alcoholFactor(alcohol: string | null): BiologicalAgeFactor | null {
  return alcohol === 'regular' ? { label: 'Regular alcohol use', years: 0.75 } : null;
}

function exerciseFactor(exercise: string | null): BiologicalAgeFactor | null {
  switch (exercise) {
    case 'none':
      return { label: 'No regular exercise', years: 1 };
    case '1_2_week':
      return { label: 'Exercise 1 to 2 times a week', years: 0.25 };
    case '3_4_week':
      return { label: 'Exercise 3 to 4 times a week', years: -0.25 };
    case '5_plus_week':
      return { label: 'Exercise 5+ times a week', years: -0.75 };
    default:
      return null;
  }
}

function activityFactor(level: string | null): BiologicalAgeFactor | null {
  switch (level) {
    case 'sedentary':
      return { label: 'Mostly sedentary day', years: 0.5 };
    case 'moderate':
      return { label: 'Moderately active day', years: -0.25 };
    case 'heavy':
      return { label: 'Very active day', years: -0.5 };
    default:
      return null;
  }
}

// Returns null until a birth year is known, because chronological age is the starting point.
export function estimateBiologicalAge(input: BiologicalAgeInput, now: Date = new Date()): BiologicalAgeResult | null {
  if (input.birthYear == null || input.birthYear < 1900 || input.birthYear > now.getFullYear()) return null;

  const chronologicalAge = now.getFullYear() - input.birthYear;
  const factors = [
    bmiFactor(input.heightCm, input.weightKg),
    sleepFactor(input.sleepHours),
    stressFactor(input.stress),
    smokingFactor(input.smoking),
    alcoholFactor(input.alcohol),
    exerciseFactor(input.exercise),
    activityFactor(input.activityLevel),
  ].filter((f): f is BiologicalAgeFactor => f !== null);

  const total = factors.reduce((sum, f) => sum + f.years, 0);
  const adjustment = Math.min(MAX_ADJUSTMENT, Math.max(MIN_ADJUSTMENT, total));
  const biologicalAge = Math.round(chronologicalAge + adjustment);

  const detailEntries: [string, unknown][] = [
    ["birth year", input.birthYear],
    ["height", input.heightCm],
    ["weight", input.weightKg],
    ["sleep", input.sleepHours],
    ["stress", input.stress],
    ["smoking", input.smoking],
    ["alcohol", input.alcohol],
    ["exercise", input.exercise],
    ["activity level", input.activityLevel],
  ];
  const missingDetails = detailEntries.filter(([, v]) => v == null || v === "").map(([name]) => name);
  const detailsUsed = DETAILS_TOTAL - missingDetails.length;

  return {
    chronologicalAge,
    biologicalAge,
    difference: biologicalAge - chronologicalAge,
    factors: [...factors].sort((a, b) => Math.abs(b.years) - Math.abs(a.years)),
    detailsUsed,
    detailsTotal: DETAILS_TOTAL,
    missingDetails,
  };
}
