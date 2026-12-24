import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { currentUser, requireAdmin } from "./lib/auth";
import { fail } from "./lib/errors";
import { role } from "./lib/validators";

/** Create or refresh the caller's row. It takes no arguments, so nobody can write another person's profile. */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw fail("UNAUTHENTICATED", "Sign in to continue.");
    if (!identity.email) throw fail("INVALID", "The Clerk session token has no email claim. See “Clerk” in the README.");
    const profile = { name: identity.givenName ?? identity.name ?? "", email: identity.email };
    const existing = await currentUser(ctx);
    if (!existing) return ctx.db.insert("users", { tokenIdentifier: identity.tokenIdentifier, ...profile, role: "user", trusted: false });
    if (existing.name !== profile.name || existing.email !== profile.email) await ctx.db.patch(existing._id, profile);
    return existing._id;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    return user && { name: user.name, role: user.role, trusted: user.trusted };
  },
});

export const listLenders = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").withIndex("by_removed", (q) => q.eq("removedAt", undefined)).take(500);
    const counts = new Map<(typeof tools)[number]["ownerId"], number>();
    for (const tool of tools) counts.set(tool.ownerId, (counts.get(tool.ownerId) ?? 0) + 1);
    const lenders = await Promise.all([...counts].map(async ([id, listings]) => {
      const user = await ctx.db.get(id);
      return user && { id, name: user.name, email: user.email, trusted: user.trusted, listings };
    }));
    return lenders.filter((l) => l !== null).sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const setTrusted = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get(userId))) throw fail("NOT_FOUND", "This lender no longer exists.");
    await ctx.db.patch(userId, { trusted });
  },
});

/**
 * Internal: run it from the Convex dashboard or CLI, never from the app.
 * npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
 */
export const setRole = internalMutation({
  args: { email: v.string(), role },
  handler: async (ctx, args) => {
    const matches = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", args.email)).take(2);
    if (matches.length !== 1) throw new Error(`Expected one user with this email, found ${matches.length}. They must sign in once first.`);
    await ctx.db.patch(matches[0]!._id, { role: args.role });
  },
});
