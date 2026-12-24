/** The endpoints n8n calls. Every request must carry a fresh, valid HMAC signature. */
import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import { REMINDER_RUN } from "./automations";
import { isFresh, requestMessage, verify } from "./lib/hmac";

const MAX_BODY = 10_000;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

type Body = Record<string, unknown>;

function signed(handler: (ctx: ActionCtx, body: Body) => Promise<Response>) {
  return httpAction(async (ctx, request) => {
    const secret = process.env.N8N_CALLBACK_SECRET;
    if (!secret) {
      console.error("N8N_CALLBACK_SECRET is not set, so every automation request is refused");
      return json({ error: "Not configured" }, 503);
    }
    const timestamp = request.headers.get("x-lendloop-timestamp") ?? "";
    const signature = request.headers.get("x-lendloop-signature") ?? "";
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: "Too large" }, 413);
    const message = requestMessage(timestamp, request.method, new URL(request.url).pathname, raw);
    // One answer for every cause, so a caller cannot learn which check failed.
    if (!isFresh(timestamp) || !(await verify(secret, message, signature))) return json({ error: "Unauthorized" }, 401);
    let body: unknown = {};
    try {
      if (raw) body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) return json({ error: "Expected an object" }, 400);
    return handler(ctx, body as Body);
  });
}

/** Error text from outside, shortened and without email addresses. */
const errorText = (value: unknown, fallback: string) => (typeof value === "string" && value ? value : fallback).replace(/\S+@\S+/g, "[address]").slice(0, 300);

const text = (value: unknown, max: number) => (typeof value === "string" && value.length > 0 && value.length <= max ? value : null);

const http = httpRouter();

http.route({
  path: "/automation/overdue", method: "GET",
  handler: signed(async (ctx) => {
    const loans = await ctx.runQuery(internal.automations.overdue, {});
    await ctx.runMutation(internal.automations.recordHeartbeat, { name: REMINDER_RUN });
    return json({ loans });
  }),
});

http.route({
  path: "/automation/claims", method: "POST",
  handler: signed(async (ctx, body) => {
    const key = text(body.key, 200);
    const executionId = text(body.executionId, 100);
    if (!key || !executionId) return json({ error: "key and executionId are required" }, 400);
    return json(await ctx.runMutation(internal.automations.claim, { key, executionId }));
  }),
});

http.route({
  path: "/automation/results", method: "POST",
  handler: signed(async (ctx, body) => {
    const key = text(body.key, 200);
    const executionId = text(body.executionId, 100);
    const { status } = body;
    if (!key || !executionId || (status !== "sent" && status !== "failed")) return json({ error: "key, executionId and status are required" }, 400);
    const error = status === "failed" ? errorText(body.error, "Sending failed") : undefined;
    return json(await ctx.runMutation(internal.automations.recordResult, { key, executionId, status, error }));
  }),
});

http.route({
  path: "/automation/failures", method: "POST",
  handler: signed(async (ctx, body) => {
    const executionId = text(body.executionId, 100);
    const workflow = text(body.workflow, 200);
    if (!executionId || !workflow) return json({ error: "executionId and workflow are required" }, 400);
    return json(await ctx.runMutation(internal.automations.recordFailure, { executionId, workflow, node: errorText(body.node, "Unknown"), message: errorText(body.message, "No message") }));
  }),
});

export default http;
