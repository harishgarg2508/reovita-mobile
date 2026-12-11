// The family history conditions the server accepts (FamilyCondition in reovita-service), with the label
// shown in the picker. Anything else is not tracked for family history, so it is not offered.
export const FAMILY_CONDITION_LABELS: Record<string, string> = {
  diabetes: 'Diabetes',
  cvd: 'Heart Disease',
  cancer: 'Cancer',
  thyroid: 'Thyroid',
  kidney: 'Kidney Disease',
};

export const FAMILY_CONDITION_OPTIONS = [...Object.values(FAMILY_CONDITION_LABELS), 'None'];

// Picker label -> server tag, and the reverse for showing saved values.
export const FAMILY_TAG_BY_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(FAMILY_CONDITION_LABELS).map(([tag, label]) => [label, tag]),
);

// A family condition picked from the condition library is kept in the relative's list as 'lib:<code>'. Its name is kept
// with its details, under the same key, so the chip can show it without another request.
export const FAMILY_LIBRARY_PREFIX = 'lib:';
export const isFamilyLibraryLabel = (label: string): boolean => label.startsWith(FAMILY_LIBRARY_PREFIX);
export const familyLibraryLabel = (code: string): string => `${FAMILY_LIBRARY_PREFIX}${code}`;
export const familyLibraryCode = (label: string): string => label.slice(FAMILY_LIBRARY_PREFIX.length);

// A family condition the person typed themselves (Add "..." as Other). Kept in the relative's list as 'typed:<text>'.
export const FAMILY_TYPED_PREFIX = 'typed:';
export const isFamilyTypedLabel = (label: string): boolean => label.startsWith(FAMILY_TYPED_PREFIX);
export const familyTypedLabel = (text: string): string => `${FAMILY_TYPED_PREFIX}${text}`;
export const familyTypedText = (label: string): string => label.slice(FAMILY_TYPED_PREFIX.length);
