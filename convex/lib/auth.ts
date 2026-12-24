import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "./errors";

/** The signed-in user's own row, or null. Identity comes only from the verified token. */
export async function currentUser(ctx: QueryCtx | MutationCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return ctx.db.query("users").withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier)).unique();
}

export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Doc<"users">> {
  const user = await currentUser(ctx);
  if (!user) throw fail("UNAUTHENTICATED", "Sign in to continue.");
  return user;
}

/** The role lives in our database and no public function can change it. */
export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw fail("FORBIDDEN", "Only an admin can do this.");
  return user;
}

/** Neighbors see first names only. */
export const firstName = (user: Doc<"users"> | null) => user?.name.trim().split(/\s+/)[0] || "A neighbor";
