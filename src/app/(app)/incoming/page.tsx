"use client";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { LoanCard, LoanGroups } from "@/components/loan-card";
import { Button, Empty, Loading, Page, PageTitle, useAction } from "@/components/ui";
import { loanState, type Loan } from "@/lib/format";

function Row({ loan }: { loan: Loan }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { busy, error, run } = useAction();
  const state = loanState(loan);
  return (
    <LoanCard loan={loan} who="to" error={error}>
      {state === "requested" && <><Button variant="primary" disabled={busy} onClick={() => run(() => approve({ id: loan.id }))}>Approve</Button><Button disabled={busy} onClick={() => run(() => decline({ id: loan.id }))}>Decline</Button></>}
      {(state === "out" || state === "overdue") && <Button disabled={busy} onClick={() => run(() => markReturned({ id: loan.id }))}>Mark as returned</Button>}
    </LoanCard>
  );
}

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming);
  return (
    <Page>
      <PageTitle title="Incoming requests" />
      {!loans ? <Loading /> : loans.length === 0 ? <Empty><p>No one has asked for your tools yet. You’ll get an email when someone does.</p></Empty> : <LoanGroups loans={loans} row={(l) => <Row key={l.id} loan={l} />} />}
    </Page>
  );
}
