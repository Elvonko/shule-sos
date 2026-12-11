/**
 * Money is stored as integer cents/minor units (KES has no minor currency in
 * practice, but integer storage keeps arithmetic exact and is portable).
 */

export function parseMoneyToCents(input: string): number | null {
  const raw = input.trim().replace(/,/g, "");
  if (!raw) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  if (!Number.isFinite(cents) || cents < 0) return null;
  return cents;
}

export function formatMoney(
  cents: number,
  currency = "KES",
  locale = "en-KE",
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function moneyInputValue(cents: number): string {
  return (cents / 100).toFixed(2);
}
