"use client";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { errorText, type LoanState } from "@/lib/format";

const BASE = "inline-flex min-h-11 items-center justify-center rounded-sm border px-4 font-semibold transition-colors disabled:cursor-default disabled:opacity-50";
export const BUTTON = {
  primary: `${BASE} border-ink bg-ink text-white hover:bg-black/75`,
  plain: `${BASE} border-soft bg-white text-ink hover:border-ink hover:bg-board`,
  danger: `${BASE} border-soft bg-white text-red hover:border-red hover:bg-red hover:text-white`,
};
export function Button({ variant = "plain", className = "", ...rest }: { variant?: keyof typeof BUTTON } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`${BUTTON[variant]} ${className}`} {...rest} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block font-semibold">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}</label>;
}

/** The width of every page that is a list rather than the board. */
export const Page = ({ children }: { children: ReactNode }) => <div className="wrap max-w-4xl py-10">{children}</div>;
export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mb-8 flex flex-wrap items-center justify-between gap-4"><h1>{title}</h1>{children}</div>;
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="max-w-lg space-y-4 text-lg">{children}</div>;
export const Loading = () => <p role="status" className="py-10 text-soft">Loading…</p>;
export const Problem = ({ children }: { children: ReactNode }) => <p role="alert" className="font-semibold text-red">{children}</p>;

const STATES: Record<LoanState, string> = { requested: "Waiting for an answer", booked: "Booked", out: "On loan", overdue: "Overdue", declined: "Declined", cancelled: "Cancelled", returned: "Returned" };
export const StateTag = ({ state }: { state: LoanState }) => <span className={`font-semibold ${state === "overdue" ? "text-red" : ["declined", "cancelled", "returned"].includes(state) ? "text-soft" : ""}`}>{STATES[state]}</span>;

/** Run a mutation once at a time and keep its error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function Dialog({ title, picture, onClose, children }: { title: string; picture?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto rounded-sm bg-white text-ink">
      {picture && <div className="board flex justify-center py-5">{picture}</div>}
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4"><h2 className="min-w-0 break-words pt-2">{title}</h2><Button onClick={onClose}>Close</Button></div>
        {children}
      </div>
    </dialog>
  );
}

/** A second step for actions that cannot be undone. */
export function ConfirmDialog({ title, text, confirm, onConfirm, onClose }: { title: string; text: string; confirm: string; onConfirm: () => Promise<unknown>; onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="mb-5">{text}</p>
      {error && <div className="mb-5"><Problem>{error}</Problem></div>}
      <Button variant="danger" disabled={busy} onClick={async () => { if (await run(onConfirm)) onClose(); }}>{confirm}</Button>
    </Dialog>
  );
}
