import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { enqueue } from "./automations";
import { firstName, requireUser } from "./lib/auth";
import { assertDay } from "./lib/dates";
import { fail } from "./lib/errors";
import { category, condition } from "./lib/validators";

const MAX_LISTINGS = 50;
const fields = { name: v.string(), category, condition, description: v.string() };

function clean<T extends { name: string; description: string }>(input: T): T {
  const name = input.name.trim();
  const description = input.description.trim();
  if (name.length < 2 || name.length > 80) throw fail("INVALID", "The name must be 2 to 80 characters.");
  if (description.length > 500) throw fail("INVALID", "The description can be up to 500 characters.");
  return { ...input, name, description };
}

const activeTools = (ctx: QueryCtx) => ctx.db.query("tools").withIndex("by_removed", (q) => q.eq("removedAt", undefined)).order("desc").take(200);

const approvedLoans = (ctx: QueryCtx, toolId: Id<"tools">) =>
  ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", "approved")).collect();

/** Out now, including overdue: approved, started and not returned. */
const outNow = (loans: Doc<"loans">[], day: string) => loans.find((l) => l.startDate <= day);

/**
 * The only query that works without signing in. It returns the name and
 * category and nothing else, not even an id.
 */
export const listPublic = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    const day = assertDay(args.today);
    const tools = await activeTools(ctx);
    const available = await Promise.all(tools.map(async (t) => !outNow(await approvedLoans(ctx, t._id), day)));
    return tools.filter((_, i) => available[i]).map((t) => ({ name: t.name, category: t.category }));
  },
});

export const list = query({
  args: { today: v.string(), category: v.optional(category) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const day = assertDay(args.today);
    const tools = (await activeTools(ctx)).filter((t) => !args.category || t.category === args.category);
    return Promise.all(tools.map(async (t) => {
      const [owner, loans] = await Promise.all([ctx.db.get(t.ownerId), approvedLoans(ctx, t._id)]);
      return {
        id: t._id, name: t.name, category: t.category, condition: t.condition, description: t.description,
        owner: { name: firstName(owner), trusted: owner?.trusted ?? false }, isMine: t.ownerId === user._id,
        onLoanUntil: outNow(loans, day)?.endDate ?? null,
        booked: loans.filter((l) => l.endDate >= day).map((l) => ({ startDate: l.startDate, endDate: l.endDate })).sort((a, b) => a.startDate.localeCompare(b.startDate)),
      };
    }));
  },
});

export const mine = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const day = assertDay(args.today);
    const tools = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", user._id).eq("removedAt", undefined)).order("desc").collect();
    return Promise.all(tools.map(async (t) => ({
      id: t._id, name: t.name, category: t.category, condition: t.condition, description: t.description,
      onLoanUntil: outNow(await approvedLoans(ctx, t._id), day)?.endDate ?? null,
    })));
  },
});

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", user._id).eq("removedAt", undefined)).take(MAX_LISTINGS);
    if (existing.length === MAX_LISTINGS) throw fail("CONFLICT", `You can list up to ${MAX_LISTINGS} tools.`);
    return ctx.db.insert("tools", { ...clean(args), ownerId: user._id });
  },
});

async function activeTool(ctx: MutationCtx, id: Id<"tools">) {
  const tool = await ctx.db.get(id);
  if (!tool || tool.removedAt !== undefined) throw fail("NOT_FOUND", "This listing no longer exists.");
  return tool;
}

/** Owner only. An admin can remove a listing but not rewrite someone's words. */
export const update = mutation({
  args: { id: v.id("tools"), ...fields },
  handler: async (ctx, { id, ...args }) => {
    const user = await requireUser(ctx);
    const tool = await activeTool(ctx, id);
    if (tool.ownerId !== user._id) throw fail("FORBIDDEN", "You can only edit your own listings.");
    await ctx.db.patch(id, clean(args));
  },
});

/** The owner, or an admin for any listing. */
export const remove = mutation({
  args: { id: v.id("tools") },
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const tool = await activeTool(ctx, id);
    const isOwner = tool.ownerId === user._id;
    if (!isOwner && user.role !== "admin") throw fail("FORBIDDEN", "You can only delete your own listings.");
    // An admin can still hide a harmful listing at once. Its loan stays open, so reminders and returns keep working.
    if (user.role !== "admin" && (await approvedLoans(ctx, id)).length) throw fail("CONFLICT", "This tool is lent out or booked. Mark the loan as returned first.");
    await ctx.db.patch(id, { removedAt: Date.now(), removedBy: user._id });
    const pending = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", id).eq("status", "requested")).collect();
    for (const loan of pending) {
      await ctx.db.patch(loan._id, { status: "declined" });
      await enqueue(ctx, loan._id, "loan.declined");
    }
  },
});
