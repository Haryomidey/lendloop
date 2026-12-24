"use client";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { LoanCard, LoanList } from "@/components/loan-card";
import { Button, Empty, Loading, PageTitle, useAction } from "@/components/ui";
import { loanState, type Loan } from "@/lib/format";

function Row({ loan }: { loan: Loan }) {
  const cancel = useMutation(api.loans.cancel);
  const { busy, error, run } = useAction();
  const state = loanState(loan);
  return <LoanCard loan={loan} who="From" error={error}>{(state === "requested" || state === "booked") && <Button disabled={busy} onClick={() => run(() => cancel({ id: loan.id }))}>Cancel</Button>}</LoanCard>;
}

export default function RequestsPage() {
  const loans = useQuery(api.loans.mine);
  return (
    <>
      <PageTitle title="My requests" />
      {!loans ? <Loading /> : loans.length === 0 ? <Empty>You haven’t asked to borrow anything yet.</Empty> : <LoanList>{loans.map((l) => <Row key={l.id} loan={l} />)}</LoanList>}
    </>
  );
}
