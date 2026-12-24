"use client";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@convex/_generated/api";
import { ToolDialog, type Listing } from "@/components/tool-dialog";
import { drawingFor, ToolDrawing } from "@/components/tool-drawing";
import { Button, ConfirmDialog, Empty, Loading, Page, PageTitle } from "@/components/ui";
import { CATEGORIES, CONDITIONS, showDay, today } from "@/lib/format";

export default function ListingsPage() {
  const tools = useQuery(api.tools.mine, { today: today() });
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<Listing | "new" | null>(null);
  const [deleting, setDeleting] = useState<Listing | null>(null);
  // The empty board links here with ?new to open the form at once.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("new")) return;
    window.history.replaceState(null, "", "/listings");
    setEditing("new");
  }, []);
  return (
    <Page>
      <PageTitle title="My listings"><Button variant="primary" onClick={() => setEditing("new")}>List a tool</Button></PageTitle>
      {!tools ? <Loading /> : tools.length === 0 ? <Empty><p>You haven’t listed anything yet. You decide on every request, so listing a tool commits you to nothing.</p></Empty> : (
        <ul className="border-b border-line">
          {tools.map((tool) => (
            <li key={tool.id} className="grid grid-cols-[4.5rem_1fr] items-center gap-x-4 gap-y-3 border-t border-line py-5 sm:grid-cols-[6rem_1fr_auto] sm:gap-x-6">
              <span className="flex aspect-square bg-board items-center justify-center self-start"><ToolDrawing drawing={drawingFor(tool.name, tool.category)} away={!!tool.onLoanUntil} className="w-3/4" /></span>
              <div className="min-w-0">
                <h2 className="break-words">{tool.name}</h2>
                <p className="mt-1 text-soft">{CATEGORIES[tool.category]}. Condition: {CONDITIONS[tool.condition].toLowerCase()}.</p>
                <p className={`font-semibold ${tool.onLoanUntil && tool.onLoanUntil < today() ? "text-red" : ""}`}>{!tool.onLoanUntil ? "On the board" : tool.onLoanUntil < today() ? `Was due back ${showDay(tool.onLoanUntil)}` : `Out until ${showDay(tool.onLoanUntil)}`}</p>
              </div>
              <div className="col-start-2 flex gap-2 sm:col-start-3"><Button onClick={() => setEditing(tool)}>Edit</Button><Button variant="danger" onClick={() => setDeleting(tool)}>Delete</Button></div>
            </li>
          ))}
        </ul>
      )}
      {editing && <ToolDialog tool={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {deleting && <ConfirmDialog title={`Delete ${deleting.name}?`} text="Open requests for it will be declined." confirm="Delete listing" onConfirm={() => remove({ id: deleting.id })} onClose={() => setDeleting(null)} />}
    </Page>
  );
}
