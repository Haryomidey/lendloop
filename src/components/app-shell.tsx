"use client";
import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { errorText } from "@/lib/format";
import { Loading, Problem, Tag } from "./ui";

const LINKS = [["/tools", "Tools"], ["/listings", "My listings"], ["/requests", "My requests"], ["/incoming", "Incoming requests"]] as const;

/** Navigation, and the step that saves the signed-in person in Convex before any page loads data. */
export function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const waiting = useQuery(api.loans.incoming, me ? {} : "skip")?.filter((l) => l.status === "requested").length;
  const [error, setError] = useState<string | null>(null);
  const path = usePathname();

  useEffect(() => {
    if (isAuthenticated) store().catch((err) => setError(errorText(err)));
  }, [isAuthenticated, store]);

  const links: readonly (readonly [string, string])[] = me?.role === "admin" ? [...LINKS, ["/admin", "Admin"]] : LINKS;
  return (
    <>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3">
          <Link href="/tools" className="font-semibold text-leaf">LendLoop</Link>
          <nav aria-label="Main" className="order-last flex w-full gap-5 overflow-x-auto sm:order-none sm:w-auto">
            {links.map(([href, name]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="whitespace-nowrap border-b-2 border-transparent py-1 text-soft hover:text-ink aria-[current=page]:border-leaf aria-[current=page]:text-ink">
                {name}{href === "/incoming" && !!waiting && <span className="ml-1.5 rounded bg-amber-tint px-1.5 text-sm font-medium text-amber">{waiting}<span className="sr-only"> waiting</span></span>}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">{me?.trusted && <Tag tone="leaf">Trusted Lender</Tag>}<UserButton /></div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8">{error ? <Problem>{error}</Problem> : me ? children : <Loading />}</main>
    </>
  );
}
