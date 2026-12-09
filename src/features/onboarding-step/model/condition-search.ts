// Search for the condition chips. Each chip has everyday words people use for it. These are wording aids only: a match is
// shown for the person to confirm or ignore. Nothing is coded here, and no condition is chosen for the person.
const CONDITION_TERMS: { label: string; terms: string[] }[] = [
  { label: 'Diabetes', terms: ['diabetes', 'diabetic', 'sugar', 'blood sugar', 'dm'] },
  { label: 'Hypertension', terms: ['hypertension', 'high bp', 'blood pressure', 'bp', 'htn'] },
  { label: 'Thyroid', terms: ['thyroid', 'hypothyroid', 'hyperthyroid', 'goitre', 'goiter'] },
  { label: 'Heart Disease', terms: ['heart', 'cardiac', 'coronary', 'cvd', 'heart disease'] },
  { label: 'Kidney Disease', terms: ['kidney', 'renal', 'ckd', 'dialysis'] },
];

const MIN_QUERY_LENGTH = 2;

// Chip labels whose words match the query. A query shorter than two letters matches nothing.
export function matchConditionLabels(query: string): string[] {
  const q = query.trim().toLowerCase();
  if (q.length < MIN_QUERY_LENGTH) return [];
  return CONDITION_TERMS.filter((c) => c.label.toLowerCase().includes(q) || c.terms.some((t) => t.includes(q) || q.includes(t))).map((c) => c.label);
}
