"use client";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import { LoanCard, LoanGroups } from "@/components/loan-card";
import { Button, BUTTON, Empty, Loading, Page, PageTitle, useAction } from "@/components/ui";
import { loanState, type Loan } from "@/lib/format";

function Row({ loan }: { loan: Loan }) {
  const cancel = useMutation(api.loans.cancel);
  const { busy, error, run } = useAction();
  const state = loanState(loan);
  return <LoanCard loan={loan} who="from" error={error}>{(state === "requested" || state === "booked") && <Button disabled={busy} onClick={() => run(() => cancel({ id: loan.id }))}>Cancel request</Button>}</LoanCard>;
}

export default function RequestsPage() {
  const loans = useQuery(api.loans.mine);
  return (
    <Page>
      <PageTitle title="My requests" />
      {!loans ? <Loading /> : loans.length === 0 ? <Empty><p>You haven’t asked to borrow anything yet.</p><Link href="/tools" className={BUTTON.primary}>Look at the board</Link></Empty> : <LoanGroups loans={loans} row={(l) => <Row key={l.id} loan={l} />} />}
    </Page>
  );
}
