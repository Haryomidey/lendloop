"use client";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, CONDITIONS, showRange, today, type Range } from "@/lib/format";
import { DateRange } from "./date-range";
import { drawingFor, ToolDrawing } from "./tool-drawing";
import { Button, BUTTON, Dialog, Problem, useAction } from "./ui";

export type Tool = FunctionReturnType<typeof api.tools.list>[number];

/** Everything about one tool, and the calendar to ask for it. */
export function RequestDialog({ tool, onClose }: { tool: Tool; onClose: () => void }) {
  const request = useMutation(api.loans.request);
  const [range, setRange] = useState<Range | null>(null);
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const overdue = !!tool.onLoanUntil && tool.onLoanUntil < today();
  const picture = <ToolDrawing drawing={drawingFor(tool.name, tool.category)} away={!!tool.onLoanUntil} className="w-32" />;
  if (sent && range) return <Dialog title={`You asked for ${showRange(range)}`} picture={picture} onClose={onClose}><p className="mb-5">{tool.owner.name} will get an email. You’ll get one too when there is an answer.</p><Link className={BUTTON.primary} href="/requests">See what I’m borrowing</Link></Dialog>;
  return (
    <Dialog title={tool.name} picture={picture} onClose={onClose}>
      <p className="text-soft">{CATEGORIES[tool.category]}. Condition: {CONDITIONS[tool.condition].toLowerCase()}. {tool.isMine ? "Your tool." : `Lent by ${tool.owner.name}${tool.owner.trusted ? ", a Trusted Lender" : ""}.`}</p>
      {tool.description && <p className="mt-3 whitespace-pre-line break-words">{tool.description}</p>}
      {/* Nobody knows when an overdue tool comes back, so Convex refuses new dates until then. */}
      {overdue ? <p className="mt-5 font-semibold">This tool is late coming back. You can ask for it once it has been returned.</p> : !tool.isMine && (
        <form className="mt-5 space-y-5 border-t border-line pt-5" onSubmit={async (e) => { e.preventDefault(); if (range && await run(() => request({ toolId: tool.id, ...range }))) setSent(true); }}>
          <DateRange booked={tool.booked} value={range} onChange={setRange} />
          {error && <Problem>{error}</Problem>}
          <Button type="submit" variant="primary" className="w-full" disabled={busy || !range}>{range ? `Ask for ${showRange(range)}` : "Choose your days"}</Button>
        </form>
      )}
    </Dialog>
  );
}
