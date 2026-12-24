"use client";
import type { ReactNode } from "react";
import { daysLate, describeMessage, loanState, showRange, type Loan, type Message } from "@/lib/format";
import { Problem, StateTag } from "./ui";

export function LoanActivity({ items }: { items: Message[] }) {
  if (!items.length) return null;
  return <ul className="mt-2 text-sm text-soft" aria-label="Recent emails">{items.map((m) => <li key={m.key} className={m.status === "failed" ? "text-rust" : undefined}>{describeMessage(m)}</li>)}</ul>;
}

export function LoanCard({ loan, who, error, children }: { loan: Loan; who: string; error?: string | null; children?: ReactNode }) {
  const state = loanState(loan);
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 break-words">{loan.toolName}<StateTag state={state} /></h2>
          <p>{showRange(loan)}{state === "overdue" && <span className="font-medium text-rust">, {daysLate(loan)} {daysLate(loan) === 1 ? "day" : "days"} late</span>}</p>
          <p className="text-soft">{who} {loan.neighbor.name}{loan.neighbor.email && <>, <a className="underline" href={`mailto:${loan.neighbor.email}`}>{loan.neighbor.email}</a></>}</p>
          <LoanActivity items={loan.activity} />
        </div>
        <div className="flex gap-2">{children}</div>
      </div>
      {error && <div className="mt-3"><Problem>{error}</Problem></div>}
    </li>
  );
}

export const LoanList = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-line rounded-lg border border-line bg-card">{children}</ul>;
