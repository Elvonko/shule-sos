export const TIMETABLE_DAYS = [1, 2, 3, 4, 5] as const;

export type TimetableDay = (typeof TIMETABLE_DAYS)[number];

export const TIMETABLE_DAY_LABELS: Record<TimetableDay, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
};

export const TIMETABLE_DAY_SHORT: Record<TimetableDay, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
};

export function isTimetableDay(value: number): value is TimetableDay {
  return (TIMETABLE_DAYS as readonly number[]).includes(value);
}

/** Parses an "HH:MM" input into minutes from midnight, or null when invalid. */
export function parseTimeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Renders minutes from midnight as "HH:MM" for display and time inputs. */
export function formatMinutes(minutes: number): string {
  const bounded = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  const hours = Math.floor(bounded / 60);
  const mins = bounded % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export type TimetableSlotView = {
  id: string;
  dayOfWeek: number;
  periodId: string;
  primary: string;
  secondary: string | null;
  room: string | null;
};

export type TimetableBoardPeriod = {
  id: string;
  name: string;
  startMinute: number;
  endMinute: number;
  startLabel: string;
  endLabel: string;
};
