"use client";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { LoanCard, LoanList } from "@/components/loan-card";
import { Button, Empty, Loading, PageTitle, useAction } from "@/components/ui";
import { loanState, type Loan } from "@/lib/format";

function Row({ loan }: { loan: Loan }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { busy, error, run } = useAction();
  const state = loanState(loan);
  return (
    <LoanCard loan={loan} who="For" error={error}>
      {state === "requested" && <><Button variant="primary" disabled={busy} onClick={() => run(() => approve({ id: loan.id }))}>Approve</Button><Button disabled={busy} onClick={() => run(() => decline({ id: loan.id }))}>Decline</Button></>}
      {(state === "out" || state === "overdue") && <Button disabled={busy} onClick={() => run(() => markReturned({ id: loan.id }))}>Mark as returned</Button>}
    </LoanCard>
  );
}

/** What needs the owner comes first; the rest keeps its newest-first order. */
const urgency = (l: Loan) => ({ requested: 0, overdue: 1, out: 2, booked: 3, returned: 4, declined: 4, cancelled: 4 })[loanState(l)];

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming);
  return (
    <>
      <PageTitle title="Incoming requests" />
      {!loans ? <Loading /> : loans.length === 0 ? <Empty>No one has asked for your tools yet.</Empty> : <LoanList>{[...loans].sort((a, b) => urgency(a) - urgency(b)).map((l) => <Row key={l.id} loan={l} />)}</LoanList>}
    </>
  );
}
