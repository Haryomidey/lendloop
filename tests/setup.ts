/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, vi } from "vitest";
import { api, internal } from "@convex/_generated/api";
import schema from "@convex/schema";
import { requestMessage, sign } from "@convex/lib/hmac";

export { api, internal };
export const WEBHOOK_SECRET = "webhook-test-secret";
export const CALLBACK_SECRET = "callback-test-secret";
export const NOW = Date.parse("2027-03-10T12:00:00Z");
export const DRILL = { name: "Cordless drill", category: "power-tools", condition: "good", description: "Two batteries" } as const;

/** Requests that reached the pretend n8n, and the status it answers with. */
export const n8n = { calls: [] as { headers: Headers; body: string }[], status: 202 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubEnv("N8N_WEBHOOK_URL", "http://n8n.test/webhook");
  vi.stubEnv("N8N_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("N8N_CALLBACK_SECRET", CALLBACK_SECRET);
  n8n.calls = [];
  n8n.status = 202;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    n8n.calls.push({ headers: new Headers(init.headers), body: String(init.body) });
    return new Response("{}", { status: n8n.status });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

export function backend() {
  const t = convexTest(schema, import.meta.glob("../convex/**/*.*s"));
  const person = async (name: string) => {
    const as = t.withIdentity({ subject: name, issuer: "https://clerk.test", tokenIdentifier: `clerk|${name}`, name: `${name} Surname`, givenName: name, email: `${name.toLowerCase()}@example.com` });
    await as.mutation(api.users.store, {});
    return as;
  };
  /** Run the deliveries that a mutation scheduled. */
  const settle = () => t.finishAllScheduledFunctions(vi.runAllTimers);
  const messages = () => t.run((ctx) => ctx.db.query("automations").collect());
  const loan = async (as: Awaited<ReturnType<typeof person>>) => (await as.query(api.loans.mine, {}))[0]!;

  /** A call as n8n makes it. */
  const call = async (method: "GET" | "POST", path: string, body?: unknown, over: { secret?: string; timestamp?: number; signedPath?: string } = {}) => {
    const raw = body === undefined ? "" : JSON.stringify(body);
    const timestamp = String(over.timestamp ?? Date.now());
    const signature = await sign(over.secret ?? CALLBACK_SECRET, requestMessage(timestamp, method, over.signedPath ?? path, raw));
    const res = await t.fetch(path, { method, headers: { "x-lendloop-timestamp": timestamp, "x-lendloop-signature": signature }, ...(raw && { body: raw }) });
    return { status: res.status, body: await res.json() };
  };
  return { t, person, settle, messages, loan, call };
}
