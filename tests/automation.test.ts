import { describe, expect, it, vi } from "vitest";
import { verify, webhookMessage } from "@convex/lib/hmac";
import { api, backend, DRILL, internal, n8n, NOW, WEBHOOK_SECRET } from "./setup";

const MINUTE = 60_000;

async function requested() {
  const b = backend();
  const [ada, ben] = [await b.person("Ada"), await b.person("Ben")];
  const toolId = await ada.mutation(api.tools.create, DRILL);
  const id = await ben.mutation(api.loans.request, { toolId, startDate: "2027-03-10", endDate: "2027-03-11" });
  await b.settle();
  return { ...b, ada, ben, id, key: `loan.requested:${id}` };
}

/** An approved loan that was due two days ago. */
async function late() {
  const b = await requested();
  await b.ada.mutation(api.loans.approve, { id: b.id });
  await b.settle();
  vi.setSystemTime(Date.parse("2027-03-13T09:00:00Z"));
  return { ...b, reminder: `loan.overdue:${b.id}:2027-03-13` };
}

describe("webhook to n8n", () => {
  it("is signed and carries only what the message needs", async () => {
    const { key, messages } = await requested();
    const [sent] = n8n.calls;
    expect(JSON.parse(sent!.body)).toEqual({
      key, event: "loan.requested", recipient: { firstName: "Ada", email: "ada@example.com" }, neighborName: "Ben", toolName: "Cordless drill", startDate: "2027-03-10", endDate: "2027-03-11",
    });
    const signature = sent!.headers.get("x-lendloop-signature")!;
    const timestamp = sent!.headers.get("x-lendloop-timestamp")!;
    expect(await verify(WEBHOOK_SECRET, webhookMessage(timestamp, sent!.body), signature)).toBe(true);
    expect(await verify(WEBHOOK_SECRET, webhookMessage(timestamp, `${sent!.body} `), signature)).toBe(false);
    expect((await messages())[0]!.status).toBe("delivered");
  });

  it("retries with growing gaps, then shows the failure", async () => {
    const { t, ada, id, messages, settle } = await requested();
    n8n.calls = [];
    n8n.status = 500;
    await ada.mutation(api.loans.approve, { id });
    await settle();
    const row = async () => (await messages()).find((m) => m.kind === "loan.approved")!;
    expect(await row()).toMatchObject({ status: "queued", attempts: 1, lastError: "n8n answered with HTTP 500" });
    await t.mutation(internal.automations.sweep, {});
    await settle();
    expect(n8n.calls).toHaveLength(1);
    for (let i = 0; i < 8; i++) {
      vi.setSystemTime(Date.now() + 241 * MINUTE);
      await t.mutation(internal.automations.sweep, {});
      await settle();
    }
    // The first message, never claimed in this test, is retried as well.
    expect(n8n.calls.filter((c) => c.body.includes("loan.approved"))).toHaveLength(6);
    expect(await row()).toMatchObject({ status: "failed", attempts: 6 });
    await t.mutation(internal.users.setRole, { email: "ada@example.com", role: "admin" });
    expect((await ada.query(api.automations.health, {})).failedMessages).toContainEqual(expect.objectContaining({ kind: "loan.approved", error: "n8n answered with HTTP 500" }));
  });

  it("delivers again when n8n accepts a message but never finishes it", async () => {
    const { t, messages, settle } = await requested();
    vi.setSystemTime(Date.now() + 11 * MINUTE);
    await t.mutation(internal.automations.sweep, {});
    await settle();
    expect(n8n.calls).toHaveLength(2);
    expect((await messages())[0]).toMatchObject({ status: "delivered", attempts: 2 });
  });
});

describe("calls from n8n", () => {
  it("needs a fresh signature made for exactly this request", async () => {
    const { call, t, key } = await requested();
    const body = { key, executionId: "1" };
    expect((await t.fetch("/automation/overdue")).status).toBe(401);
    expect((await call("POST", "/automation/claims", body, { secret: "wrong" })).status).toBe(401);
    expect((await call("POST", "/automation/claims", body, { secret: WEBHOOK_SECRET })).status).toBe(401);
    expect((await call("POST", "/automation/claims", body, { timestamp: Date.now() - 6 * MINUTE })).status).toBe(401);
    expect((await call("POST", "/automation/claims", body, { signedPath: "/automation/results" })).status).toBe(401);
    expect((await call("POST", "/automation/claims", { key })).status).toBe(400);
    expect((await call("POST", "/automation/claims", body)).body).toEqual({ claimed: true });
  });

  it("is refused while the secret is not configured", async () => {
    const { call } = await requested();
    vi.stubEnv("N8N_CALLBACK_SECRET", "");
    expect((await call("GET", "/automation/overdue")).status).toBe(503);
  });

  it("gives a message to one execution and records its result once", async () => {
    const { call, key, messages, ben, loan } = await requested();
    const claim = (executionId: string) => call("POST", "/automation/claims", { key, executionId });
    const result = (executionId: string, status: string, error?: string) => call("POST", "/automation/results", { key, executionId, status, error });
    expect((await claim("1")).body).toEqual({ claimed: true });
    expect((await claim("1")).body).toEqual({ claimed: true });
    expect((await claim("2")).body).toEqual({ claimed: false, reason: "in-progress" });
    expect((await result("2", "failed")).body).toEqual({ recorded: false, reason: "not-the-holder" });
    expect((await result("1", "sent")).body).toEqual({ recorded: true });
    expect((await result("1", "sent")).body).toEqual({ recorded: false, reason: "already-sent" });
    expect((await result("1", "failed")).body).toEqual({ recorded: false, reason: "already-sent" });
    expect((await claim("3")).body).toEqual({ claimed: false, reason: "already-sent" });
    expect((await messages())[0]).toMatchObject({ status: "sent", sentAt: expect.closeTo(NOW, -2) });
    expect((await loan(ben)).activity).toMatchObject([{ kind: "loan.requested", status: "sent", at: expect.closeTo(NOW, -2) }]);
  });

  it("queues a message again when sending failed, and hides addresses in the error", async () => {
    const { call, key, messages } = await requested();
    await call("POST", "/automation/claims", { key, executionId: "1" });
    await call("POST", "/automation/results", { key, executionId: "1", status: "failed", error: "550 <ada@example.com> rejected" });
    expect((await messages())[0]).toMatchObject({ status: "queued", lastError: "550 [address] rejected" });
  });

  it("records a failed run once", async () => {
    const { call, t } = await requested();
    const failure = { executionId: "9", workflow: "LendLoop: overdue reminders", node: "Send email", message: "Connection refused" };
    expect((await call("POST", "/automation/failures", failure)).body).toEqual({ recorded: true });
    expect((await call("POST", "/automation/failures", failure)).body).toEqual({ recorded: false, reason: "duplicate" });
    expect(await t.run((ctx) => ctx.db.query("workflowFailures").collect())).toHaveLength(1);
  });
});

describe("overdue reminders", () => {
  it("lists each overdue loan until today's reminder is sent, and again tomorrow", async () => {
    const { call, reminder, messages, id } = await late();
    const due = async () => (await call("GET", "/automation/overdue")).body.loans;
    expect(await due()).toEqual([{ key: reminder, recipient: { firstName: "Ben", email: "ben@example.com" }, toolName: "Cordless drill", dueDate: "2027-03-11", daysOverdue: 2 }]);
    for (const executionId of ["1", "2"]) await call("POST", "/automation/claims", { key: reminder, executionId });
    for (let i = 0; i < 2; i++) await call("POST", "/automation/results", { key: reminder, executionId: "1", status: "sent" });
    expect(await due()).toEqual([]);
    expect((await messages()).filter((m) => m.kind === "loan.overdue")).toHaveLength(1);
    vi.setSystemTime(Date.parse("2027-03-14T09:00:00Z"));
    expect(await due()).toMatchObject([{ key: `loan.overdue:${id}:2027-03-14`, daysOverdue: 3 }]);
  });

  it("does not remind after the return, before the due date, or for made-up keys", async () => {
    const { call, reminder, ada, id } = await late();
    const claim = async (key: string) => (await call("POST", "/automation/claims", { key, executionId: "1" })).body;
    expect(await claim(`loan.overdue:${id}:2027-03-12`)).toEqual({ claimed: false, reason: "not-needed" });
    expect(await claim("loan.overdue:nonsense:2027-03-13")).toEqual({ claimed: false, reason: "not-needed" });
    await ada.mutation(api.loans.markReturned, { id });
    expect((await call("GET", "/automation/overdue")).body.loans).toEqual([]);
    expect(await claim(reminder)).toEqual({ claimed: false, reason: "not-needed" });
  });

  it("allows another try on the same day after a failure", async () => {
    const { call, reminder } = await late();
    await call("POST", "/automation/claims", { key: reminder, executionId: "1" });
    await call("POST", "/automation/results", { key: reminder, executionId: "1", status: "failed", error: "Mail server is down" });
    expect((await call("GET", "/automation/overdue")).body.loans).toHaveLength(1);
    expect((await call("POST", "/automation/claims", { key: reminder, executionId: "2" })).body).toEqual({ claimed: true });
  });

  it("marks a reminder as failed when its run goes silent", async () => {
    const { t, call, reminder, messages } = await late();
    await call("POST", "/automation/claims", { key: reminder, executionId: "1" });
    vi.setSystemTime(Date.now() + 11 * MINUTE);
    await t.mutation(internal.automations.sweep, {});
    expect((await messages()).find((m) => m.key === reminder)).toMatchObject({ status: "failed" });
  });
});
