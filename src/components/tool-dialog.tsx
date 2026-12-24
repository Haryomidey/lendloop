"use client";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, CONDITIONS, type Category, type Condition } from "@/lib/format";
import { Button, Dialog, Field, Problem, useAction } from "./ui";

export type Listing = FunctionReturnType<typeof api.tools.mine>[number];

export function ToolDialog({ tool, onClose }: { tool: Listing | null; onClose: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [form, setForm] = useState({ name: tool?.name ?? "", category: tool?.category ?? ("power-tools" as Category), condition: tool?.condition ?? ("good" as Condition), description: tool?.description ?? "" });
  const { busy, error, run } = useAction();
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  return (
    <Dialog title={tool ? "Edit listing" : "List a tool"} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => (tool ? update({ id: tool.id, ...form }) : create(form)))) onClose(); }}>
        <Field label="Name"><input className="field" required minLength={2} maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Category"><select className="field" value={form.category} onChange={(e) => set({ category: e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></Field>
          <Field label="Condition"><select className="field" value={form.condition} onChange={(e) => set({ condition: e.target.value as Condition })}>{Object.entries(CONDITIONS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></Field>
        </div>
        <Field label="Description" hint="Size, accessories, or anything to know before using it."><textarea className="field" rows={3} maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        {error && <Problem>{error}</Problem>}
        <Button type="submit" variant="primary" disabled={busy}>{tool ? "Save changes" : "List tool"}</Button>
      </form>
    </Dialog>
  );
}
