"use client";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { ToolDialog, type Listing } from "@/components/tool-dialog";
import { Button, ConfirmDialog, Empty, Loading, PageTitle, Tag } from "@/components/ui";
import { CATEGORIES, CONDITIONS, showDay, today } from "@/lib/format";

export default function ListingsPage() {
  const tools = useQuery(api.tools.mine, { today: today() });
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<Listing | "new" | null>(null);
  const [deleting, setDeleting] = useState<Listing | null>(null);
  return (
    <>
      <PageTitle title="My listings"><Button variant="primary" onClick={() => setEditing("new")}>List a tool</Button></PageTitle>
      {!tools ? <Loading /> : tools.length === 0 ? <Empty>You haven’t listed a tool yet.</Empty> : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-card">
          {tools.map((tool) => (
            <li key={tool.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0"><h2 className="break-words">{tool.name}</h2><p className="text-sm text-soft">{CATEGORIES[tool.category]}, {CONDITIONS[tool.condition].toLowerCase()}</p></div>
              <div className="flex items-center gap-2">{tool.onLoanUntil ? <Tag tone="amber">Out until {showDay(tool.onLoanUntil)}</Tag> : <Tag tone="leaf">Available</Tag>}<Button onClick={() => setEditing(tool)}>Edit</Button><Button variant="danger" onClick={() => setDeleting(tool)}>Delete</Button></div>
            </li>
          ))}
        </ul>
      )}
      {editing && <ToolDialog tool={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {deleting && <ConfirmDialog title={`Delete ${deleting.name}?`} text="Open requests for it will be declined." confirm="Delete listing" onConfirm={() => remove({ id: deleting.id })} onClose={() => setDeleting(null)} />}
    </>
  );
}
