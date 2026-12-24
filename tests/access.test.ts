import { describe, expect, it } from "vitest";
import { api, backend, DRILL, internal } from "./setup";

const DAY = { startDate: "2027-03-12", endDate: "2027-03-14" };

async function neighborhood() {
  const b = backend();
  const [ada, ben, cy] = [await b.person("Ada"), await b.person("Ben"), await b.person("Cy")];
  const toolId = await ada.mutation(api.tools.create, DRILL);
  return { ...b, ada, ben, cy, toolId };
}

describe("public access", () => {
  it("shows only the name and category of available tools", async () => {
    const { t, ada, ben, toolId } = await neighborhood();
    expect(await t.query(api.tools.listPublic, { today: "2027-03-10" })).toEqual([{ name: "Cordless drill", category: "power-tools" }]);
    const id = await ben.mutation(api.loans.request, { toolId, ...DAY });
    await ada.mutation(api.loans.approve, { id });
    expect(await t.query(api.tools.listPublic, { today: "2027-03-10" })).toHaveLength(1);
    expect(await t.query(api.tools.listPublic, { today: "2027-03-13" })).toEqual([]);
  });

  it("refuses everything else without a session", async () => {
    const { t, toolId } = await neighborhood();
    for (const attempt of [
      t.query(api.tools.list, { today: "2027-03-10" }), t.query(api.loans.mine, {}), t.query(api.loans.incoming, {}), t.query(api.loans.all, {}), t.query(api.automations.health, {}),
      t.mutation(api.users.store, {}), t.mutation(api.tools.create, DRILL), t.mutation(api.tools.remove, { id: toolId }), t.mutation(api.loans.request, { toolId, ...DAY }),
    ]) await expect(attempt).rejects.toThrow("Sign in to continue");
  });
});

describe("listings", () => {
  it("lets only the owner edit, and only the owner or an admin remove", async () => {
    const { t, ada, ben, cy, toolId } = await neighborhood();
    await expect(ben.mutation(api.tools.update, { id: toolId, ...DRILL, name: "Mine now" })).rejects.toThrow("your own listings");
    await expect(ben.mutation(api.tools.remove, { id: toolId })).rejects.toThrow("your own listings");
    await ada.mutation(api.tools.update, { id: toolId, ...DRILL, name: "  Hammer drill " });
    expect((await ada.query(api.tools.mine, { today: "2027-03-10" }))[0]!.name).toBe("Hammer drill");

    await t.mutation(internal.users.setRole, { email: "cy@example.com", role: "admin" });
    await expect(cy.mutation(api.tools.update, { id: toolId, ...DRILL })).rejects.toThrow("your own listings");
    await cy.mutation(api.tools.remove, { id: toolId });
    expect(await ada.query(api.tools.mine, { today: "2027-03-10" })).toEqual([]);
  });

  it("declines open requests when a listing is deleted, and keeps a lent tool listed", async () => {
    const { ada, ben, cy, toolId, loan } = await neighborhood();
    const booked = await ben.mutation(api.loans.request, { toolId, ...DAY });
    await cy.mutation(api.loans.request, { toolId, startDate: "2027-04-01", endDate: "2027-04-02" });
    await ada.mutation(api.loans.approve, { id: booked });
    await expect(ada.mutation(api.tools.remove, { id: toolId })).rejects.toThrow("lent out or booked");
    await ben.mutation(api.loans.cancel, { id: booked });
    await ada.mutation(api.tools.remove, { id: toolId });
    expect((await loan(cy)).status).toBe("declined");
  });
});

describe("roles", () => {
  it("keeps admin functions from users, and roles out of the public API", async () => {
    const { t, ada, ben } = await neighborhood();
    const adaId = await ada.mutation(api.users.store, {});
    for (const attempt of [ben.query(api.loans.all, {}), ben.query(api.users.listLenders, {}), ben.query(api.automations.health, {}), ben.mutation(api.users.setTrusted, { userId: adaId, trusted: true })])
      await expect(attempt).rejects.toThrow("Only an admin");
    await t.mutation(internal.users.setRole, { email: "ben@example.com", role: "admin" });
    await ben.mutation(api.users.setTrusted, { userId: adaId, trusted: true });
    expect((await ben.query(api.tools.list, { today: "2027-03-10" }))[0]!.owner).toEqual({ name: "Ada", trusted: true });
    // Signing in again must not reset what an admin decided.
    await ada.mutation(api.users.store, {});
    expect(await ada.query(api.users.me, {})).toMatchObject({ role: "user", trusted: true });
  });

  it("does not let an admin act on other people's loans", async () => {
    const { t, ben, cy, toolId } = await neighborhood();
    await t.mutation(internal.users.setRole, { email: "cy@example.com", role: "admin" });
    const id = await ben.mutation(api.loans.request, { toolId, ...DAY });
    await expect(cy.mutation(api.loans.approve, { id })).rejects.toThrow("not found among your tools");
    expect(await cy.query(api.loans.all, {})).toHaveLength(1);
  });
});

describe("loans", () => {
  it("lets only the owner answer, and only the borrower cancel", async () => {
    const { ada, ben, cy, toolId } = await neighborhood();
    const id = await ben.mutation(api.loans.request, { toolId, ...DAY });
    for (const as of [ben, cy]) for (const fn of [api.loans.approve, api.loans.decline, api.loans.markReturned]) await expect(as.mutation(fn, { id })).rejects.toThrow("not found among your tools");
    for (const as of [ada, cy]) await expect(as.mutation(api.loans.cancel, { id })).rejects.toThrow("not found among yours");
    expect(await cy.query(api.loans.mine, {})).toEqual([]);
    expect(await cy.query(api.loans.incoming, {})).toEqual([]);
  });

  it("shares email addresses only while a loan is approved", async () => {
    const { ada, ben, toolId, loan } = await neighborhood();
    const id = await ben.mutation(api.loans.request, { toolId, startDate: "2027-03-10", endDate: "2027-03-11" });
    expect((await loan(ben)).neighbor).toEqual({ name: "Ada", email: null });
    await ada.mutation(api.loans.approve, { id });
    expect((await loan(ben)).neighbor.email).toBe("ada@example.com");
    await ada.mutation(api.loans.markReturned, { id });
    expect((await loan(ben)).neighbor.email).toBeNull();
  });

  it("rejects bad dates and your own tool", async () => {
    const { ada, ben, toolId } = await neighborhood();
    const ask = (startDate: string, endDate: string) => ben.mutation(api.loans.request, { toolId, startDate, endDate });
    await expect(ask("2027-03-09", "2027-03-11")).rejects.toThrow("in the past");
    await expect(ask("2027-03-12", "2027-03-11")).rejects.toThrow("before the start");
    await expect(ask("2027-03-12", "2027-04-11")).rejects.toThrow("up to 30 days");
    await expect(ask("2027-02-31", "2027-03-11")).rejects.toThrow("valid date");
    await expect(ada.mutation(api.loans.request, { toolId, ...DAY })).rejects.toThrow("your own tool");
  });

  it("never books the same day twice, and declines the requests that lose", async () => {
    const { ada, ben, cy, toolId, loan } = await neighborhood();
    const first = await ben.mutation(api.loans.request, { toolId, ...DAY });
    const second = await cy.mutation(api.loans.request, { toolId, startDate: "2027-03-14", endDate: "2027-03-16" });
    await ada.mutation(api.loans.approve, { id: first });
    expect((await loan(cy)).status).toBe("declined");
    await expect(ada.mutation(api.loans.approve, { id: second })).rejects.toThrow("already answered");
    await expect(cy.mutation(api.loans.request, { toolId, startDate: "2027-03-13", endDate: "2027-03-13" })).rejects.toThrow("not free");
    await cy.mutation(api.loans.request, { toolId, startDate: "2027-03-15", endDate: "2027-03-16" });
  });
});
