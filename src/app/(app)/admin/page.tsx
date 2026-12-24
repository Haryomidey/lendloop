"use client";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { LoanActivity } from "@/components/loan-card";
import { Button, ConfirmDialog, Loading, Page, PageTitle, Problem, StateTag, useAction } from "@/components/ui";
import { ago, loanState, showRange, today } from "@/lib/format";

const LIST = "divide-y divide-line border-y border-line";
/** The reminder run is daily, so a longer silence means that n8n is not running. */
const SILENT_MS = 26 * 3_600_000;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mb-12"><h2 className="mb-3">{title}</h2>{children}</section>;
}

function Health() {
  const health = useQuery(api.automations.health);
  if (!health) return <Loading />;
  const problems = [
    ...health.failures.map((f) => ({ id: f.id, at: f.at, title: `${f.workflow}, at “${f.node}”`, text: f.message })),
    ...health.failedMessages.map((m) => ({ id: m.id, at: m.at, title: `${m.kind} was not sent`, text: m.error })),
  ].sort((a, b) => b.at - a.at);
  const silent = health.lastReminderRun === null || Date.now() - health.lastReminderRun > SILENT_MS;
  return (
    <div className="space-y-3">
      <p>{health.lastReminderRun === null ? "The overdue check has never run." : `The overdue check last ran ${ago(health.lastReminderRun)}.`} {silent && <span className="font-semibold text-red">Check that n8n is running.</span>}</p>
      {problems.length === 0 ? <p className="text-soft">No failures recorded.</p> : <ul className={LIST}>{problems.map((p) => <li key={p.id} className="py-4"><p className="font-semibold">{p.title} <span className="font-normal text-soft">{ago(p.at)}</span></p><p className="break-words text-soft">{p.text}</p></li>)}</ul>}
    </div>
  );
}

function Lender({ lender }: { lender: FunctionReturnType<typeof api.users.listLenders>[number] }) {
  const setTrusted = useMutation(api.users.setTrusted);
  const { busy, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div><p className="font-semibold">{lender.name}{lender.trusted && <span className="font-normal">, Trusted Lender</span>}</p><p className="text-sm text-soft">{lender.email}, {lender.listings} {lender.listings === 1 ? "listing" : "listings"}</p></div>
      <Button disabled={busy} onClick={() => run(() => setTrusted({ userId: lender.id, trusted: !lender.trusted }))}>{lender.trusted ? "Remove trust" : "Mark as trusted"}</Button>
      {error && <Problem>{error}</Problem>}
    </li>
  );
}

/** Convex refuses every query here to anyone but an admin. This check only avoids showing an error page. */
export default function AdminPage() {
  const me = useQuery(api.users.me);
  if (!me) return <Page><Loading /></Page>;
  return me.role === "admin" ? <Admin /> : <Page><Problem>Only an admin can open this page.</Problem></Page>;
}

function Admin() {
  const lenders = useQuery(api.users.listLenders);
  const loans = useQuery(api.loans.all);
  const tools = useQuery(api.tools.list, { today: today() });
  const remove = useMutation(api.tools.remove);
  const [removing, setRemoving] = useState<{ id: NonNullable<typeof tools>[number]["id"]; name: string } | null>(null);
  return (
    <Page>
      <PageTitle title="Admin" />
      <Section title="Automation"><Health /></Section>
      <Section title="Loans">
        {!loans ? <Loading /> : loans.length === 0 ? <p className="text-soft">No loans yet.</p> : <ul className={LIST}>{loans.map((l) => <li key={l.id} className="flex flex-wrap items-start justify-between gap-x-6 py-4"><div className="min-w-0"><p className="break-words font-semibold">{l.toolName}</p><p className="text-soft">{showRange(l)}, {l.owner} to {l.borrower}</p><LoanActivity items={l.activity} /></div><StateTag state={loanState(l)} /></li>)}</ul>}
      </Section>
      <Section title="Lenders">{!lenders ? <Loading /> : lenders.length === 0 ? <p className="text-soft">No lenders yet.</p> : <ul className={LIST}>{lenders.map((l) => <Lender key={l.id} lender={l} />)}</ul>}</Section>
      <Section title="Listings">
        {!tools ? <Loading /> : tools.length === 0 ? <p className="text-soft">No listings yet.</p> : <ul className={LIST}>{tools.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-4"><p><span className="font-semibold">{t.name}</span> <span className="text-soft">from {t.owner.name}</span></p><Button variant="danger" onClick={() => setRemoving(t)}>Remove</Button></li>)}</ul>}
      </Section>
      {removing && <ConfirmDialog title={`Remove ${removing.name}?`} text="Neighbors will no longer see it, and open requests will be declined. A loan in progress continues until the owner marks it as returned." confirm="Remove listing" onConfirm={() => remove({ id: removing.id })} onClose={() => setRemoving(null)} />}
    </Page>
  );
}
