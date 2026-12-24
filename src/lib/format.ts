import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import type { api } from "@convex/_generated/api";
import { daysBetween, today } from "@convex/lib/dates";

export { today };
export type Range = { startDate: string; endDate: string };
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

export const CATEGORIES = { "power-tools": "Power tools", "hand-tools": "Hand tools", garden: "Garden", kitchen: "Kitchen", camping: "Camping", cleaning: "Cleaning", other: "Other" } as const;
export type Category = keyof typeof CATEGORIES;
export const CONDITIONS = { "like-new": "Like new", good: "Good", worn: "Worn, works" } as const;
export type Condition = keyof typeof CONDITIONS;

export type Loan = FunctionReturnType<typeof api.loans.mine>[number];
export type Message = Loan["activity"][number];

const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });
export const showDay = (value: string) => day.format(new Date(`${value}T00:00:00Z`));
export const showRange = (l: Range) => (l.startDate === l.endDate ? showDay(l.startDate) : `${showDay(l.startDate)} – ${showDay(l.endDate)}`);

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(at: number, now = Date.now()): string {
  const minutes = Math.round((at - now) / 60_000);
  if (minutes > -1) return "just now";
  if (minutes > -60) return relative.format(minutes, "minute");
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / 1440), "day");
}

const SUBJECT: Record<Message["kind"], string> = {
  "loan.requested": "Request email", "loan.approved": "Approval email", "loan.declined": "Decline email", "loan.cancelled": "Cancellation email", "loan.returned": "Return email", "loan.overdue": "Reminder",
};
/** For example “Reminder sent 2 days ago”. */
export function describeMessage(m: Message, now?: number): string {
  if (m.status === "sent") return `${SUBJECT[m.kind]} sent ${ago(m.at, now)}`;
  return m.status === "failed" ? `${SUBJECT[m.kind]} could not be sent` : `${SUBJECT[m.kind]} is on its way`;
}

export type LoanState = "requested" | "booked" | "out" | "overdue" | "declined" | "cancelled" | "returned";
export function loanState(l: Pick<Loan, "status" | "startDate" | "endDate">, now = today()): LoanState {
  if (l.status !== "approved") return l.status;
  return l.endDate < now ? "overdue" : l.startDate <= now ? "out" : "booked";
}
export const daysLate = (l: Pick<Loan, "endDate">) => daysBetween(l.endDate, today());

/** The message of an error meant for the user, or a neutral one. */
export function errorText(err: unknown): string {
  if (err instanceof ConvexError && typeof err.data === "object" && err.data && "message" in err.data) return String(err.data.message);
  return "Something went wrong. Please try again.";
}
