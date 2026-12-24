"use client";
import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { RequestDialog, type Tool } from "@/components/request-dialog";
import { drawingFor, ToolDrawing, type Drawing } from "@/components/tool-drawing";
import { BUTTON, Loading } from "@/components/ui";
import { CATEGORIES, showDay, today, type Category } from "@/lib/format";

const EMPTY_HOOKS: Drawing[] = ["drill", "ladder", "handSaw", "mower", "hammer", "mixer", "spade", "tent"];

function status(tool: Tool): string {
  if (tool.onLoanUntil) return tool.onLoanUntil < today() ? "Late coming back" : `Out until ${showDay(tool.onLoanUntil)}`;
  return tool.isMine ? "On the board" : "Free today";
}

/** One hook on the board: the tool, or its shadow, above a paper label. The whole hook opens the tool. */
function Hook({ tool, onOpen }: { tool: Tool; onOpen: () => void }) {
  const late = !!tool.onLoanUntil && tool.onLoanUntil < today();
  return (
    <li className="flex">
      <button type="button" onClick={onOpen} className="group flex w-full flex-col text-left">
        <ToolDrawing drawing={drawingFor(tool.name, tool.category)} away={!!tool.onLoanUntil} className="mx-auto mb-4 w-3/5 max-w-40 origin-top transition-transform duration-200 group-hover:rotate-3 motion-reduce:transition-none" />
        <span className="flex w-full flex-1 flex-col bg-white p-3 sm:p-4">
          <span className="sign line-clamp-3 break-words text-xl group-hover:underline">{tool.name}</span>
          <span className="mt-1 text-soft">{tool.isMine ? "Yours" : tool.owner.name}{tool.owner.trusted && ", Trusted Lender"}</span>
          <span className={`mt-auto pt-2 font-semibold ${late ? "text-red" : ""}`}>{status(tool)}</span>
        </span>
      </button>
    </li>
  );
}

export default function ToolsPage() {
  const [category, setCategory] = useState<Category | "">("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Tool["id"] | null>(null);
  const tools = useQuery(api.tools.list, { today: today() });
  const words = search.trim().toLowerCase();
  const shown = tools?.filter((t) => (!category || t.category === category) && (!words || `${t.name} ${t.description}`.toLowerCase().includes(words)));
  const opened = tools?.find((t) => t.id === open);
  return (
    <>
      <div className="wrap py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4"><h1>What do you need?</h1><input type="search" aria-label="Search the board" placeholder="Drill, ladder, tent" className="field sm:w-72" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div role="group" aria-label="Category" className="-mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {([["", "Everything"], ...Object.entries(CATEGORIES)] as [Category | "", string][]).map(([key, name]) => <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)} className="min-h-11 shrink-0 rounded-sm px-3 hover:bg-board aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-white">{name}</button>)}
        </div>
      </div>
      <div className="board min-h-[70vh] flex-1">
        <div className="wrap py-10">
          {!shown || !tools ? <Loading /> : tools.length === 0 ? (
            <>
              <div className="mb-10 max-w-md bg-white p-6"><h2>Every hook is empty</h2><p className="mb-5 mt-2">Nobody has listed a tool yet. Hang up the first one and your neighbors can ask to borrow it.</p><Link href="/listings?new" className={BUTTON.primary}>List a tool</Link></div>
              <div aria-hidden="true" className="grid grid-cols-2 gap-10 sm:grid-cols-4">{EMPTY_HOOKS.map((d) => <ToolDrawing key={d} drawing={d} away className="mx-auto w-full max-w-40" />)}</div>
            </>
          ) : shown.length === 0 ? <div className="max-w-md bg-white p-6"><h2>Nothing like that on the board</h2><p className="mb-5 mt-2">Try another word or category.</p><button type="button" className={BUTTON.plain} onClick={() => { setSearch(""); setCategory(""); }}>Show everything</button></div> : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">{shown.map((tool) => <Hook key={tool.id} tool={tool} onOpen={() => setOpen(tool.id)} />)}</ul>
          )}
        </div>
      </div>
      {opened && <RequestDialog tool={opened} onClose={() => setOpen(null)} />}
    </>
  );
}
