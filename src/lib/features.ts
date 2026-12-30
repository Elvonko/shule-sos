export const SCHOOL_FEATURES = [
  "students",
  "attendance",
  "timetable",
  "guardians",
  "fees",
  "capitation",
  "messages",
] as const;

export type SchoolFeature = (typeof SCHOOL_FEATURES)[number];

export const SCHOOL_FEATURE_LABELS: Record<SchoolFeature, string> = {
  students: "Learners",
  attendance: "Attendance",
  timetable: "Timetable",
  guardians: "Guardians",
  fees: "Fees",
  capitation: "Capitation",
  messages: "Messages",
};
