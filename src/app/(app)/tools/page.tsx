"use client";
import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { RequestDialog, type Tool } from "@/components/request-dialog";
import { Button, Empty, Loading, PageTitle, Tag } from "@/components/ui";
import { CATEGORIES, CONDITIONS, showDay, today, type Category } from "@/lib/format";

export default function ToolsPage() {
  const [category, setCategory] = useState<Category | "">("");
  const [asking, setAsking] = useState<Tool | null>(null);
  const tools = useQuery(api.tools.list, { today: today(), ...(category && { category }) });
  return (
    <>
      <PageTitle title="Tools">
        <label className="flex items-center gap-2"><span className="text-soft">Category</span>
          <select className="field w-auto" value={category} onChange={(e) => setCategory(e.target.value as Category | "")}><option value="">All</option>{Object.entries(CATEGORIES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
        </label>
      </PageTitle>
      {!tools ? <Loading /> : tools.length === 0 ? <Empty>{category ? "No tools in this category yet." : "No tools are listed yet. Add yours under My listings."}</Empty> : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <li key={tool.id} className="flex flex-col rounded-lg border border-line bg-card p-4">
              <div className="flex items-start justify-between gap-3"><h2 className="break-words">{tool.name}</h2>{tool.onLoanUntil ? <Tag tone="amber">{tool.onLoanUntil < today() ? "Overdue" : `Out until ${showDay(tool.onLoanUntil)}`}</Tag> : <Tag tone="leaf">Available</Tag>}</div>
              <p className="text-sm text-soft">{CATEGORIES[tool.category]}, {CONDITIONS[tool.condition].toLowerCase()}</p>
              {tool.description && <p className="mt-2 whitespace-pre-line break-words">{tool.description}</p>}
              <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                <p className="text-sm text-soft">{tool.isMine ? "Your tool" : `From ${tool.owner.name}`}{tool.owner.trusted && <span className="block font-medium text-leaf">Trusted Lender</span>}</p>
                {/* Nobody knows when an overdue tool comes back, so Convex refuses new dates until then. */}
                {!tool.isMine && !(tool.onLoanUntil && tool.onLoanUntil < today()) && <Button onClick={() => setAsking(tool)}>Request</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {asking && <RequestDialog tool={asking} onClose={() => setAsking(null)} />}
    </>
  );
}
