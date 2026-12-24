"use client";
import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { errorText } from "@/lib/format";
import { Loading, Page, Problem } from "./ui";

const LINKS = [["/tools", "Board"], ["/listings", "My listings"], ["/requests", "My requests"], ["/incoming", "Incoming requests"]] as const;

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
    <div className="flex min-h-dvh flex-col">
      <header className="border-b-4 border-ink">
        <div className="wrap flex flex-wrap items-center gap-x-8">
          <Link href="/tools" className="sign py-4 text-2xl">LendLoop</Link>
          <nav aria-label="Main" className="order-last -mx-4 flex w-[calc(100%+2rem)] justify-between overflow-x-auto px-2 sm:justify-start sm:order-none sm:mx-0 sm:w-auto sm:px-0">
            {links.map(([href, name]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex min-h-12 items-center whitespace-nowrap px-2 hover:bg-board aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-white sm:min-h-16 sm:px-4">
                {name}{href === "/incoming" && !!waiting && <span className="ml-2 bg-board px-1.5 text-sm font-bold text-ink">{waiting}<span className="sr-only"> waiting</span></span>}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 py-3">{me?.trusted && <span className="text-sm font-semibold">Trusted Lender</span>}<UserButton /></div>
        </div>
      </header>
      <main className="flex flex-1 flex-col">{error ? <Page><Problem>{error}</Problem></Page> : me ? children : <Page><Loading /></Page>}</main>
    </div>
  );
}
