import { fail } from "./errors";

const DAY = 86_400_000;

/** LendLoop counts days in UTC, so the app, Convex and n8n always agree on "today". */
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function assertDay(value: string): string {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  // The round trip rejects dates such as 2026-02-31.
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw fail("INVALID", "Enter a valid date.");
  return value;
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

export const overlaps = (a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }) =>
  a.startDate <= b.endDate && b.startDate <= a.endDate;
