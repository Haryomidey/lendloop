"use client";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { errorText, type LoanState } from "@/lib/format";

const BUTTON = {
  primary: "border-leaf bg-leaf text-white hover:bg-leaf-dark",
  plain: "border-line bg-card text-ink hover:border-soft",
  danger: "border-line bg-card text-rust hover:border-rust",
};
export function Button({ variant = "plain", className = "", ...rest }: { variant?: keyof typeof BUTTON } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`rounded-md border px-3 py-1.5 font-medium transition-colors disabled:cursor-default disabled:opacity-50 ${BUTTON[variant]} ${className}`} {...rest} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block font-medium">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}</label>;
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1>{title}</h1>{children}</div>;
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-soft">{children}</p>;
export const Loading = () => <p role="status" className="py-10 text-center text-soft">Loading…</p>;
export const Problem = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-md bg-rust-tint px-3 py-2 text-rust">{children}</p>;

const TONE = { leaf: "bg-leaf-tint text-leaf-dark", amber: "bg-amber-tint text-amber", rust: "bg-rust-tint text-rust", none: "bg-line/60 text-soft" };
export const Tag = ({ tone = "none", children }: { tone?: keyof typeof TONE; children: ReactNode }) => <span className={`inline-block whitespace-nowrap rounded px-2 text-sm font-medium ${TONE[tone]}`}>{children}</span>;

const STATES: Record<LoanState, [string, keyof typeof TONE]> = {
  requested: ["Waiting for an answer", "amber"], booked: ["Booked", "leaf"], out: ["On loan", "leaf"], overdue: ["Overdue", "rust"], declined: ["Declined", "none"], cancelled: ["Cancelled", "none"], returned: ["Returned", "none"],
};
export const StateTag = ({ state }: { state: LoanState }) => <Tag tone={STATES[state][1]}>{STATES[state][0]}</Tag>;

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

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-lg bg-card p-5 text-ink">
      <div className="mb-4 flex items-center justify-between gap-4"><h2>{title}</h2><Button onClick={onClose}>Close</Button></div>
      {children}
    </dialog>
  );
}

/** A second step for actions that cannot be undone. */
export function ConfirmDialog({ title, text, confirm, onConfirm, onClose }: { title: string; text: string; confirm: string; onConfirm: () => Promise<unknown>; onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="mb-4">{text}</p>
      {error && <div className="mb-4"><Problem>{error}</Problem></div>}
      <Button variant="danger" disabled={busy} onClick={async () => { if (await run(onConfirm)) onClose(); }}>{confirm}</Button>
    </Dialog>
  );
}
