import { v } from "convex/values";

export const role = v.union(v.literal("user"), v.literal("admin"));

export const category = v.union(
  v.literal("power-tools"), v.literal("hand-tools"), v.literal("garden"), v.literal("kitchen"),
  v.literal("camping"), v.literal("cleaning"), v.literal("other"),
);
export const condition = v.union(v.literal("like-new"), v.literal("good"), v.literal("worn"));

export const loanStatus = v.union(
  v.literal("requested"), v.literal("approved"), v.literal("declined"), v.literal("cancelled"), v.literal("returned"),
);

export const automationKind = v.union(
  v.literal("loan.requested"), v.literal("loan.approved"), v.literal("loan.declined"),
  v.literal("loan.cancelled"), v.literal("loan.returned"), v.literal("loan.overdue"),
);

/**
 * queued -> delivered (n8n accepted it) -> claimed (an execution is sending it) -> sent
 * Any step can fall back to queued for a retry, or end as failed.
 */
export const automationStatus = v.union(
  v.literal("queued"), v.literal("delivered"), v.literal("claimed"), v.literal("sent"), v.literal("failed"),
);
