export const CAPITATION_LEVELS = ["PP", "PRIMARY", "JSS", "SECONDARY"] as const;

export type CapitationLevel = (typeof CAPITATION_LEVELS)[number];

export const CAPITATION_LEVEL_LABELS: Record<CapitationLevel, string> = {
  PP: "Pre-primary",
  PRIMARY: "Primary",
  JSS: "Junior secondary",
  SECONDARY: "Secondary",
};

export const CAPITATION_TERMS = ["TERM_1", "TERM_2", "TERM_3"] as const;
export type CapitationTerm = (typeof CAPITATION_TERMS)[number];

export const CAPITATION_TERM_LABELS: Record<CapitationTerm, string> = {
  TERM_1: "Term 1",
  TERM_2: "Term 2",
  TERM_3: "Term 3",
};

export const SCHOOL_CATEGORIES = ["PUBLIC", "PRIVATE"] as const;
export type SchoolCategory = (typeof SCHOOL_CATEGORIES)[number];

export const SCHOOL_CATEGORY_LABELS: Record<SchoolCategory, string> = {
  PUBLIC: "Public school",
  PRIVATE: "Private school",
};

export function isCapitationLevel(value: string): value is CapitationLevel {
  return (CAPITATION_LEVELS as readonly string[]).includes(value);
}

export function isCapitationTerm(value: string): value is CapitationTerm {
  return (CAPITATION_TERMS as readonly string[]).includes(value);
}

/** Maps the free-text SchoolClass.level used by existing data to capitation levels. */
export function normaliseCapitationLevel(value: string | null | undefined): CapitationLevel | null {
  if (!value) return null;
  const key = value.trim().toLowerCase();

  if (["pp", "pre-primary", "preprimary", "preschool", "early years", "baby class"].includes(key)) {
    return "PP";
  }
  if (["jss", "junior secondary", "junior school", "grade 7", "grade 8", "grade 9"].includes(key)) {
    return "JSS";
  }
  if (
    ["secondary", "senior secondary", "form 1", "form 2", "form 3", "form 4"].includes(key) ||
    /^form\s*\d+$/.test(key) ||
    /^grade\s*(10|11|12)$/.test(key)
  ) {
    return "SECONDARY";
  }
  if (
    ["primary", "grade 1", "grade 2", "grade 3", "grade 4", "grade 5", "grade 6"].includes(key) ||
    /^grade\s*[1-6]$/.test(key)
  ) {
    return "PRIMARY";
  }
  if (isCapitationLevel(key.toUpperCase())) return key.toUpperCase() as CapitationLevel;
  return null;
}
