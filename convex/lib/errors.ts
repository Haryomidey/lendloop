import { ConvexError } from "convex/values";

export type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "CONFLICT";

/** An error that is safe to show. Convex hides the text of every other error from clients. */
export const fail = (code: ErrorCode, message: string) => new ConvexError({ code, message });
