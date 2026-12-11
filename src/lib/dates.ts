const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function partsInTimeZone(timeZone: string, date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);

  return {
    year: parts.find((part) => part.type === "year")?.value ?? "1970",
    month: parts.find((part) => part.type === "month")?.value ?? "01",
    day: parts.find((part) => part.type === "day")?.value ?? "01",
  };
}

/** The school-local calendar date as YYYY-MM-DD. */
export function dateKeyInTimeZone(date: Date, timeZone: string): string {
  const { year, month, day } = partsInTimeZone(timeZone, date);
  return `${year}-${month}-${day}`;
}

export function todayKey(timeZone: string, now = new Date()): string {
  return dateKeyInTimeZone(now, timeZone);
}

export function isValidDateKey(value: string): boolean {
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const [, year, month, day] = match;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() + 1 === Number(month) &&
    date.getUTCDate() === Number(day)
  );
}

/** Storage form: UTC midnight of the calendar date. */
export function dateKeyToDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function dateToKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function addDaysToKey(key: string, days: number): string {
  const date = dateKeyToDate(key);
  date.setUTCDate(date.getUTCDate() + days);
  return dateToKey(date);
}

/** 0 = Sunday, 6 = Saturday, for the calendar date itself. */
export function weekdayOfKey(key: string): number {
  return dateKeyToDate(key).getUTCDay();
}
