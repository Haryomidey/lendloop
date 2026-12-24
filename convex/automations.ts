/**
 * The Convex side of the n8n integration: an outbox for loan events, and the
 * idempotent claims and results that n8n writes back.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { firstName, requireAdmin } from "./lib/auth";
import { daysBetween, today } from "./lib/dates";
import { sign, webhookMessage } from "./lib/hmac";

const MINUTE = 60_000;
/** Wait after each failed delivery. When the list is used up, the message is marked as failed. */
const BACKOFF = [1, 5, 15, 60, 240].map((m) => m * MINUTE);
/** How long n8n has to claim a delivered message, and then to report on a claimed one. */
const LEASE = 10 * MINUTE;
export const REMINDER_RUN = "overdue-reminders";

type Kind = Doc<"automations">["kind"];
const isReminder = (kind: Kind) => kind === "loan.overdue";

/** Queue a message in the same transaction as the change it is about: either both happen or neither does. */
export async function enqueue(ctx: MutationCtx, loanId: Id<"loans">, kind: Exclude<Kind, "loan.overdue">) {
  const key = `${kind}:${loanId}`;
  const id = await ctx.db.insert("automations", { key, kind, loanId, status: "queued", attempts: 0, retryAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.automations.deliver, { id });
}

const byKey = (ctx: QueryCtx, key: string) => ctx.db.query("automations").withIndex("by_key", (q) => q.eq("key", key)).unique();

/** Put a message back in the queue, or give up after the last attempt. */
const retryOrFail = (row: Doc<"automations">, lastError: string) => {
  const wait = isReminder(row.kind) ? undefined : BACKOFF[row.attempts - 1];
  return wait === undefined
    ? { status: "failed" as const, retryAt: undefined, lastError }
    : { status: "queued" as const, retryAt: Date.now() + wait, lastError };
};

// ---------- Convex -> n8n ----------

/** Reserve one delivery and build its payload with only what the message needs. Null when there is nothing to do. */
export const beginDelivery = internalMutation({
  args: { id: v.id("automations") },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    if (!row || row.retryAt === undefined || row.retryAt > Date.now() || isReminder(row.kind)) return null;
    const loan = await ctx.db.get(row.loanId);
    if (!loan) return null;
    const toOwner = row.kind === "loan.requested" || row.kind === "loan.cancelled";
    const [recipient, other] = await Promise.all([ctx.db.get(toOwner ? loan.ownerId : loan.borrowerId), ctx.db.get(toOwner ? loan.borrowerId : loan.ownerId)]);
    if (!recipient) return null;
    // The lease covers a crash between here and the answer from n8n.
    await ctx.db.patch(id, { status: "queued", attempts: row.attempts + 1, retryAt: Date.now() + LEASE });
    return {
      key: row.key, event: row.kind,
      recipient: { firstName: firstName(recipient), email: recipient.email },
      neighborName: firstName(other), toolName: loan.toolName, startDate: loan.startDate, endDate: loan.endDate,
    };
  },
});

export const deliver = internalAction({
  args: { id: v.id("automations") },
  handler: async (ctx, { id }) => {
    const payload = await ctx.runMutation(internal.automations.beginDelivery, { id });
    if (!payload) return;
    let error: string | undefined;
    try {
      const { N8N_WEBHOOK_URL: url, N8N_WEBHOOK_SECRET: secret } = process.env;
      if (!url || !secret) throw new Error("N8N_WEBHOOK_URL or N8N_WEBHOOK_SECRET is not set in Convex");
      const body = JSON.stringify(payload);
      const timestamp = String(Date.now());
      const response = await fetch(url, {
        method: "POST", body, signal: AbortSignal.timeout(10_000), redirect: "error",
        headers: { "content-type": "application/json", "x-lendloop-timestamp": timestamp, "x-lendloop-signature": await sign(secret, webhookMessage(timestamp, body)) },
      });
      if (!response.ok) error = `n8n answered with HTTP ${response.status}`;
    } catch (err) {
      error = err instanceof Error ? err.message : "Unknown error";
    }
    await ctx.runMutation(internal.automations.endDelivery, { id, error });
  },
});

export const endDelivery = internalMutation({
  args: { id: v.id("automations"), error: v.optional(v.string()) },
  handler: async (ctx, { id, error }) => {
    const row = await ctx.db.get(id);
    // n8n may already have claimed or finished it, even if its answer to us was lost.
    if (!row || row.status !== "queued") return;
    await ctx.db.patch(id, error ? retryOrFail(row, error.slice(0, 300)) : { status: "delivered", retryAt: Date.now() + LEASE, lastError: undefined });
  },
});

/** Runs every minute. Retries what is due and catches work that n8n accepted but never finished. */
export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const due = await ctx.db.query("automations").withIndex("by_retry", (q) => q.gt("retryAt", 0).lte("retryAt", Date.now())).take(100);
    for (const row of due) {
      const stalled = row.status === "claimed" || row.status === "delivered";
      if (stalled && (isReminder(row.kind) || row.attempts > BACKOFF.length)) await ctx.db.patch(row._id, { status: "failed", retryAt: undefined, lastError: "n8n accepted the message but never reported a result" });
      else if (row.attempts > BACKOFF.length) await ctx.db.patch(row._id, { status: "failed", retryAt: undefined, lastError: row.lastError ?? "Delivery did not finish" });
      else await ctx.scheduler.runAfter(0, internal.automations.deliver, { id: row._id });
    }
  },
});

// ---------- n8n -> Convex (called only by the signed routes in http.ts) ----------

const reminderKey = (loanId: Id<"loans">, day: string) => `loan.overdue:${loanId}:${day}`;

/** Overdue loans that still need today's reminder. */
export const overdue = internalQuery({
  args: {},
  handler: async (ctx) => {
    const day = today();
    const loans = [];
    for await (const loan of ctx.db.query("loans").withIndex("by_status_and_end", (q) => q.eq("status", "approved").lt("endDate", day))) {
      const key = reminderKey(loan._id, day);
      if ((await byKey(ctx, key))?.status === "sent") continue;
      const borrower = await ctx.db.get(loan.borrowerId);
      if (!borrower) continue;
      loans.push({ key, recipient: { firstName: firstName(borrower), email: borrower.email }, toolName: loan.toolName, dueDate: loan.endDate, daysOverdue: daysBetween(loan.endDate, day) });
      if (loans.length === 200) break;
    }
    return loans;
  },
});

export const recordHeartbeat = internalMutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const row = await ctx.db.query("heartbeats").withIndex("by_name", (q) => q.eq("name", name)).unique();
    if (row) await ctx.db.patch(row._id, { at: Date.now() });
    else await ctx.db.insert("heartbeats", { name, at: Date.now() });
  },
});

/** Today's reminder row for a loan that is really overdue, created on first use. */
async function reminderRow(ctx: MutationCtx, key: string) {
  const [, rawId, day] = /^loan\.overdue:([^:]+):(\d{4}-\d{2}-\d{2})$/.exec(key) ?? [];
  const loanId = rawId && ctx.db.normalizeId("loans", rawId);
  if (!loanId || day !== today()) return null;
  const loan = await ctx.db.get(loanId);
  if (loan?.status !== "approved" || loan.endDate >= day) return null;
  const id = await ctx.db.insert("automations", { key, kind: "loan.overdue", loanId, status: "queued", attempts: 0 });
  return ctx.db.get(id);
}

/**
 * Ask for permission to send one message. Exactly one execution gets it, so a
 * webhook that arrives twice, or a workflow run twice, sends one message.
 */
export const claim = internalMutation({
  args: { key: v.string(), executionId: v.string() },
  handler: async (ctx, { key, executionId }) => {
    const row = (await byKey(ctx, key)) ?? (await reminderRow(ctx, key));
    if (!row) return { claimed: false, reason: "not-needed" };
    if (row.status === "sent") return { claimed: false, reason: "already-sent" };
    const held = row.status === "claimed" && (row.retryAt ?? 0) > Date.now();
    // The same execution may ask again: its first answer was lost.
    if (held && row.executionId !== executionId) return { claimed: false, reason: "in-progress" };
    // Between the daily fetch and now, the tool may have come back.
    if (isReminder(row.kind) && (await ctx.db.get(row.loanId))?.status !== "approved") return { claimed: false, reason: "not-needed" };
    await ctx.db.patch(row._id, { status: "claimed", executionId, retryAt: Date.now() + LEASE });
    return { claimed: true };
  },
});

/** Record the outcome. Repeating it changes nothing, and nothing can undo "sent". */
export const recordResult = internalMutation({
  args: { key: v.string(), executionId: v.string(), status: v.union(v.literal("sent"), v.literal("failed")), error: v.optional(v.string()) },
  handler: async (ctx, { key, executionId, status, error }) => {
    const row = await byKey(ctx, key);
    if (!row) return { recorded: false, reason: "unknown-key" };
    if (row.status === "sent") return { recorded: false, reason: "already-sent" };
    if (status === "sent") {
      await ctx.db.patch(row._id, { status: "sent", sentAt: Date.now(), retryAt: undefined, lastError: undefined, executionId });
      return { recorded: true };
    }
    // A late failure from an older execution must not disturb the one that holds the claim now.
    if (row.status !== "claimed" || row.executionId !== executionId) return { recorded: false, reason: "not-the-holder" };
    await ctx.db.patch(row._id, retryOrFail(row, error ?? "Sending failed"));
    return { recorded: true };
  },
});

export const recordFailure = internalMutation({
  args: { executionId: v.string(), workflow: v.string(), node: v.string(), message: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("workflowFailures").withIndex("by_execution", (q) => q.eq("executionId", args.executionId)).unique();
    if (existing) return { recorded: false, reason: "duplicate" };
    await ctx.db.insert("workflowFailures", args);
    return { recorded: true };
  },
});

// ---------- Admin view ----------

export const health = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [failures, failed, heartbeat] = await Promise.all([
      ctx.db.query("workflowFailures").order("desc").take(10),
      ctx.db.query("automations").withIndex("by_status", (q) => q.eq("status", "failed")).order("desc").take(10),
      ctx.db.query("heartbeats").withIndex("by_name", (q) => q.eq("name", REMINDER_RUN)).unique(),
    ]);
    return {
      lastReminderRun: heartbeat?.at ?? null,
      failures: failures.map((f) => ({ id: f._id, at: f._creationTime, workflow: f.workflow, node: f.node, message: f.message })),
      failedMessages: failed.map((m) => ({ id: m._id, at: m._creationTime, kind: m.kind, attempts: m.attempts, error: m.lastError ?? "" })),
    };
  },
});
