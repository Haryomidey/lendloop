import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { automationKind, automationStatus, category, condition, loanStatus, role } from "./lib/validators";

export default defineSchema({
  users: defineTable({
    /** Issuer and subject from the verified Clerk token. */
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    role,
    trusted: v.boolean(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    /** Listings are hidden, not erased, so past loans keep their history. */
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
  })
    .index("by_removed", ["removedAt"])
    .index("by_owner", ["ownerId", "removedAt"]),

  loans: defineTable({
    toolId: v.id("tools"),
    /** Copied when the request is made, so later edits do not rewrite history. */
    toolName: v.string(),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    /** Calendar days as YYYY-MM-DD, both inclusive. */
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool", ["toolId", "status"])
    .index("by_borrower", ["borrowerId", "status"])
    .index("by_owner", ["ownerId"])
    .index("by_status_and_end", ["status", "endDate"]),

  /**
   * One row per message the automation must send. It is both the outbox for
   * n8n and the record that makes write-backs idempotent: `key` is unique.
   */
  automations: defineTable({
    key: v.string(),
    kind: automationKind,
    loanId: v.id("loans"),
    status: automationStatus,
    /** Webhook deliveries tried so far. Always 0 for reminders, which n8n fetches. */
    attempts: v.number(),
    /** When unfinished work is picked up again. Absent once the row is final. */
    retryAt: v.optional(v.number()),
    /** The n8n execution that currently holds, or last held, this message. */
    executionId: v.optional(v.string()),
    sentAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"])
    .index("by_retry", ["retryAt"]),

  /** Failed n8n executions, reported by the error workflow. */
  workflowFailures: defineTable({
    executionId: v.string(),
    workflow: v.string(),
    node: v.string(),
    message: v.string(),
  }).index("by_execution", ["executionId"]),

  /** Last sign of life from a scheduled workflow, so its silence is visible. */
  heartbeats: defineTable({ name: v.string(), at: v.number() }).index("by_name", ["name"]),
});
