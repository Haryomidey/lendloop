"use client";
import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import { Empty, Loading } from "@/components/ui";
import { CATEGORIES, today } from "@/lib/format";

const CTA = "inline-block rounded-md bg-leaf px-4 py-2.5 font-medium text-white hover:bg-leaf-dark";

export default function HomePage() {
  const tools = useQuery(api.tools.listPublic, { today: today() });
  return (
    <main className="mx-auto max-w-4xl px-5 py-14 sm:py-20">
      <p className="text-lg font-semibold text-leaf">LendLoop</p>
      <h1 className="mt-4 max-w-xl text-4xl leading-tight sm:text-5xl">Borrow what you need. Lend what you don’t.</h1>
      <p className="mb-7 mt-4 max-w-lg text-lg text-soft">A tool board for your neighborhood. Ask for the dates you need, and we remind people when it’s time to bring things back.</p>
      <Show when="signed-out"><SignInButton mode="modal"><button type="button" className={CTA}>Sign in to lend or borrow</button></SignInButton></Show>
      <Show when="signed-in"><Link href="/tools" className={CTA}>Open the tool board</Link></Show>

      <section className="mt-16" aria-labelledby="available">
        <h2 id="available" className="mb-3">Available now</h2>
        {!tools ? <Loading /> : tools.length === 0 ? <Empty>No tools are listed yet. Sign in to add the first one.</Empty> : (
          <ul className="grid border-t border-line sm:grid-cols-2 sm:gap-x-10">
            {tools.map((tool, i) => <li key={i} className="flex justify-between gap-4 border-b border-line py-2.5"><span className="font-medium">{tool.name}</span><span className="text-soft">{CATEGORIES[tool.category]}</span></li>)}
          </ul>
        )}
      </section>
    </main>
  );
}
