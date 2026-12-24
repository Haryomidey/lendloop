"use client";
import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import { drawingFor, ToolDrawing, type Drawing } from "@/components/tool-drawing";
import { BUTTON, Loading } from "@/components/ui";
import { CATEGORIES, today } from "@/lib/format";

const HERO: [Drawing, boolean?][] = [["drill"], ["handSaw"], ["ladder", true], ["hammer"], ["mower"], ["wrench", true], ["shears"], ["mixer"], ["screwdriver"], ["tent", true], ["spade"], ["toolbox"]];
/** One drill, seen three times: hanging, away, and back. */
const STEPS: { title: string; text: string; away?: boolean }[] = [
  { title: "You ask for the days", text: "Booked days are crossed out in the calendar. The owner gets an email and says yes or no." },
  { title: "The tool goes, its shadow stays", text: "After a yes, you see each other’s email address to arrange the pickup. Everyone else sees when it is due back.", away: true },
  { title: "You bring it back", text: "The owner confirms the return. If you forget, you get a reminder every day it is late." },
];

function Enter({ children }: { children: string }) {
  return (
    <>
      <Show when="signed-out"><SignInButton mode="modal"><button type="button" className={`${BUTTON.primary} px-6 text-lg`}>{children}</button></SignInButton></Show>
      <Show when="signed-in"><Link href="/tools" className={`${BUTTON.primary} px-6 text-lg`}>Open the board</Link></Show>
    </>
  );
}

export default function HomePage() {
  const tools = useQuery(api.tools.listPublic, { today: today() });
  return (
    <main>
      <div className="bg-board">
        <div className="wrap grid items-center gap-x-10 gap-y-8 pb-14 pt-6 lg:grid-cols-[5fr_7fr] lg:pb-16">
          <p className="sign text-2xl lg:col-span-2">LendLoop</p>
          <div>
            <h1 className="text-[clamp(2.75rem,2rem+3.6vw,4.5rem)]">Borrow tools from your neighbors</h1>
            <p className="mb-8 mt-5 max-w-md text-lg">See what people near you will lend, ask for it, and hang up a few tools of your own.</p>
            <Enter>Sign in to lend or borrow</Enter>
          </div>
          <div className="board -mx-4 grid grid-cols-4 gap-x-4 gap-y-6 p-6 sm:mx-0 sm:gap-x-8 lg:-mr-8" aria-hidden="true">{HERO.map(([drawing, away]) => <ToolDrawing key={drawing} drawing={drawing} away={away} className="w-full" />)}</div>
        </div>
      </div>

      <section className="wrap py-14 lg:py-20" aria-labelledby="available">
        <h2 id="available" className="mb-6 text-3xl">On the board today</h2>
        {!tools ? <Loading /> : tools.length === 0 ? <p className="max-w-lg text-lg">Every hook is empty right now. Sign in and hang up the first tool.</p> : (
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool, i) => <li key={i} className="flex items-center gap-4 border-t border-line py-3"><span className="shrink-0 bg-board p-1.5"><ToolDrawing drawing={drawingFor(tool.name, tool.category)} className="size-11" /></span><span className="min-w-0"><span className="block break-words font-semibold">{tool.name}</span><span className="text-soft">{CATEGORIES[tool.category]}</span></span></li>)}
          </ul>
        )}
      </section>

      <section className="bg-board" aria-labelledby="how">
        <div className="wrap py-14 lg:py-20">
          <h2 id="how" className="mb-10 text-3xl">How a loan goes</h2>
          <ol className="grid gap-10 md:grid-cols-3">{STEPS.map((step) => (
            <li key={step.title} className="grid grid-cols-[6rem_1fr] items-start gap-x-5 md:block">
              <div className="board -mx-1 mb-5 flex justify-center py-2 md:mx-0 md:py-8"><ToolDrawing drawing="drill" away={step.away} className="w-20 md:w-36" /></div>
              <div><h3 className="mb-2 text-xl font-bold">{step.title}</h3><p className="max-w-sm">{step.text}</p></div>
            </li>
          ))}</ol>
        </div>
      </section>
    </main>
  );
}
