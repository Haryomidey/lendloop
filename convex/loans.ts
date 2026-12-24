import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { enqueue } from "./automations";
import { firstName, requireAdmin, requireUser } from "./lib/auth";
import { assertDay, daysBetween, overlaps, today } from "./lib/dates";
import { fail } from "./lib/errors";

const MAX_DAYS = 30;
const MAX_PENDING = 10;

const withStatus = (ctx: QueryCtx, toolId: Id<"tools">, status: Doc<"loans">["status"]) =>
  ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", status)).collect();

/** An unreturned tool that is past its end date blocks every later date too. */
async function assertFree(ctx: QueryCtx, toolId: Id<"tools">, range: { startDate: string; endDate: string }) {
  const approved = await withStatus(ctx, toolId, "approved");
  const day = today();
  if (approved.some((l) => overlaps(l, range) || l.endDate < day)) throw fail("CONFLICT", "The tool is not free on these dates.");
}

/** A loan the caller owns the tool of. Everyone else gets the same answer as for a loan that does not exist. */
async function incomingLoan(ctx: MutationCtx, id: Id<"loans">) {
  const user = await requireUser(ctx);
  const loan = await ctx.db.get(id);
  if (!loan || loan.ownerId !== user._id) throw fail("NOT_FOUND", "This request was not found among your tools.");
  return loan;
}

async function settle(ctx: MutationCtx, loan: Doc<"loans">, status: "approved" | "declined" | "cancelled" | "returned") {
  await ctx.db.patch(loan._id, { status, ...(status === "returned" && { returnedAt: Date.now() }) });
  await enqueue(ctx, loan._id, `loan.${status}`);
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const range = { startDate: assertDay(args.startDate), endDate: assertDay(args.endDate) };
    if (range.startDate < today()) throw fail("INVALID", "The start date is in the past.");
    if (range.endDate < range.startDate) throw fail("INVALID", "The end date is before the start date.");
    if (daysBetween(range.startDate, range.endDate) >= MAX_DAYS) throw fail("INVALID", `A loan can last up to ${MAX_DAYS} days.`);
    if (daysBetween(today(), range.startDate) > 365) throw fail("INVALID", "Choose a start date within a year.");

    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removedAt !== undefined) throw fail("NOT_FOUND", "This listing no longer exists.");
    if (tool.ownerId === user._id) throw fail("INVALID", "This is your own tool.");
    const pending = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", user._id).eq("status", "requested")).collect();
    if (pending.some((l) => l.toolId === tool._id && overlaps(l, range))) throw fail("CONFLICT", "You already asked for this tool on these dates.");
    if (pending.length >= MAX_PENDING) throw fail("CONFLICT", `You can have up to ${MAX_PENDING} open requests.`);
    await assertFree(ctx, tool._id, range);

    const id = await ctx.db.insert("loans", { ...range, toolId: tool._id, toolName: tool.name, ownerId: tool.ownerId, borrowerId: user._id, status: "requested" });
    await enqueue(ctx, id, "loan.requested");
    return id;
  },
});

/** Convex runs mutations as serializable transactions, so two approvals cannot book the same day. */
export const approve = mutation({
  args: { id: v.id("loans") },
  handler: async (ctx, { id }) => {
    const loan = await incomingLoan(ctx, id);
    if (loan.status !== "requested") throw fail("CONFLICT", "This request was already answered or cancelled.");
    if (loan.endDate < today()) throw fail("CONFLICT", "The requested dates have passed.");
    await assertFree(ctx, loan.toolId, loan);
    await settle(ctx, loan, "approved");
    const others = await withStatus(ctx, loan.toolId, "requested");
    for (const other of others) if (overlaps(other, loan)) await settle(ctx, other, "declined");
  },
});

export const decline = mutation({
  args: { id: v.id("loans") },
  handler: async (ctx, { id }) => {
    const loan = await incomingLoan(ctx, id);
    if (loan.status !== "requested") throw fail("CONFLICT", "This request was already answered or cancelled.");
    await settle(ctx, loan, "declined");
  },
});

/** The owner confirms the return. A borrower who could do it alone could also silence their own reminders. */
export const markReturned = mutation({
  args: { id: v.id("loans") },
  handler: async (ctx, { id }) => {
    const loan = await incomingLoan(ctx, id);
    if (loan.status !== "approved") throw fail("CONFLICT", "Only an approved loan can be returned.");
    if (loan.startDate > today()) throw fail("CONFLICT", "This loan has not started yet.");
    await settle(ctx, loan, "returned");
  },
});

/** The borrower can withdraw until the loan starts. */
export const cancel = mutation({
  args: { id: v.id("loans") },
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(id);
    if (!loan || loan.borrowerId !== user._id) throw fail("NOT_FOUND", "This request was not found among yours.");
    const open = loan.status === "requested" || (loan.status === "approved" && loan.startDate > today());
    if (!open) throw fail("CONFLICT", "This loan can no longer be cancelled.");
    await settle(ctx, loan, "cancelled");
  },
});

/** Recent messages about a loan, without error details or addresses. */
async function activity(ctx: QueryCtx, loanId: Id<"loans">) {
  const rows = await ctx.db.query("automations").withIndex("by_loan", (q) => q.eq("loanId", loanId)).order("desc").take(3);
  return rows.map((r) => ({ key: r.key, kind: r.kind, status: r.status, at: r.sentAt ?? r._creationTime }));
}

const base = (loan: Doc<"loans">) => ({ id: loan._id, toolName: loan.toolName, startDate: loan.startDate, endDate: loan.endDate, status: loan.status, returnedAt: loan.returnedAt ?? null });

/** Email addresses are shared between the two neighbors only while a loan is approved. */
async function forNeighbor(ctx: QueryCtx, loan: Doc<"loans">, otherId: Id<"users">) {
  const [other, tool] = await Promise.all([ctx.db.get(otherId), ctx.db.get(loan.toolId)]);
  return { ...base(loan), category: tool?.category ?? ("other" as const), neighbor: { name: firstName(other), email: loan.status === "approved" ? (other?.email ?? null) : null }, activity: await activity(ctx, loan._id) };
}

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", user._id)).collect();
    loans.sort((a, b) => b._creationTime - a._creationTime);
    return Promise.all(loans.slice(0, 100).map((l) => forNeighbor(ctx, l, l.ownerId)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_owner", (q) => q.eq("ownerId", user._id)).order("desc").take(100);
    return Promise.all(loans.map((l) => forNeighbor(ctx, l, l.borrowerId)));
  },
});

export const all = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return Promise.all(loans.map(async (l) => {
      const [owner, borrower] = await Promise.all([ctx.db.get(l.ownerId), ctx.db.get(l.borrowerId)]);
      return { ...base(l), owner: owner?.name ?? "Deleted user", borrower: borrower?.name ?? "Deleted user", activity: await activity(ctx, l._id) };
    }));
  },
});
