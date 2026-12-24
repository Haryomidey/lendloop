"use client";
import type { ReactNode } from "react";
import { daysLate, describeMessage, loanState, showRange, type Loan, type LoanState, type Message } from "@/lib/format";
import { drawingFor, ToolDrawing } from "./tool-drawing";
import { Problem, StateTag } from "./ui";

const PAST: LoanState[] = ["returned", "declined", "cancelled"];

export function LoanActivity({ items }: { items: Message[] }) {
  if (!items.length) return null;
  return <ul className="mt-2 text-sm text-soft" aria-label="Recent emails">{items.map((m) => <li key={m.key} className={m.status === "failed" ? "text-red" : undefined}>{describeMessage(m)}</li>)}</ul>;
}

export function LoanCard({ loan, who, error, children }: { loan: Loan; who: string; error?: string | null; children?: ReactNode }) {
  const state = loanState(loan);
  const late = daysLate(loan);
  return (
    <li className="grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-3 border-t border-line py-5 sm:grid-cols-[6rem_1fr_auto] sm:gap-x-6">
      <span className="flex aspect-square bg-board items-center justify-center self-start"><ToolDrawing drawing={drawingFor(loan.toolName, loan.category)} away={state === "out" || state === "overdue"} className="w-3/4" /></span>
      <div className="min-w-0">
        <h3 className="break-words text-lg font-bold">{loan.toolName}</h3>
        <p>{showRange(loan)}, {who} {loan.neighbor.name}</p>
        {state === "overdue" && <p className="font-semibold text-red">{late} {late === 1 ? "day" : "days"} late</p>}
        {PAST.includes(state) && <p><StateTag state={state} /></p>}
        {loan.neighbor.email && <p><a className="break-all underline underline-offset-2" href={`mailto:${loan.neighbor.email}`}>{loan.neighbor.email}</a></p>}
        <LoanActivity items={loan.activity} />
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
      </div>
      <div className="col-start-2 flex flex-wrap items-start gap-2 empty:hidden sm:col-start-3">{children}</div>
    </li>
  );
}

const GROUPS: [string, LoanState[]][] = [["Late", ["overdue"]], ["Waiting for an answer", ["requested"]], ["On loan now", ["out"]], ["Coming up", ["booked"]], ["Earlier", PAST]];

/** What needs attention comes first. Each group keeps its newest-first order. */
export function LoanGroups({ loans, row }: { loans: Loan[]; row: (loan: Loan) => ReactNode }) {
  return <div className="space-y-10">{GROUPS.map(([title, states]) => {
    const group = loans.filter((l) => states.includes(loanState(l)));
    return group.length > 0 && <section key={title}><h2 className="mb-3">{title}</h2><ul className="border-b border-line">{group.map(row)}</ul></section>;
  })}</div>;
}
