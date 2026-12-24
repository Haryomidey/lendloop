"use client";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { showRange, today } from "@/lib/format";
import { Button, Dialog, Field, Problem, useAction } from "./ui";

export type Tool = FunctionReturnType<typeof api.tools.list>[number];

export function RequestDialog({ tool, onClose }: { tool: Tool; onClose: () => void }) {
  const request = useMutation(api.loans.request);
  const [startDate, setStart] = useState(today());
  const [endDate, setEnd] = useState(today());
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  if (sent) return <Dialog title="Request sent" onClose={onClose}><p>{tool.owner.name} will get an email. Follow the answer in <Link className="font-medium text-leaf underline" href="/requests">My requests</Link>.</p></Dialog>;
  return (
    <Dialog title={`Request ${tool.name}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => request({ toolId: tool.id, startDate, endDate }))) setSent(true); }}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="First day"><input type="date" required className="field" min={today()} value={startDate} onChange={(e) => { setStart(e.target.value); if (e.target.value > endDate) setEnd(e.target.value); }} /></Field>
          <Field label="Last day"><input type="date" required className="field" min={startDate} value={endDate} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <p className="text-sm text-soft">Up to 30 days.{tool.booked.length > 0 && ` Already booked: ${tool.booked.map(showRange).join(", ")}.`}</p>
        {error && <Problem>{error}</Problem>}
        <Button type="submit" variant="primary" disabled={busy}>Send request</Button>
      </form>
    </Dialog>
  );
}
