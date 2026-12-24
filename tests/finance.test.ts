import { describe, expect, it } from "vitest";
import { availableBalance, localInsights, parseAmount, parseReceipt, validDate } from "../lib/finance";
import { scrubEvent } from "../lib/telemetry";
import { convexTest } from "convex-test";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";

const modules = import.meta.glob("../convex/**/*.ts");
const base = { merchant: "Corner shop", amount: 1250, category: "Groceries" as const, date: "2026-12-24" };

describe("money and receipts", () => {
  it("parses ZAR without floating-point rounding and rejects bad values", () => {
    expect(parseAmount("R 1 234,56")).toBe(123456);
    expect(parseAmount("R 1,234.56")).toBe(123456);
    expect(parseAmount("12.34")).toBe(1234);
    expect(parseAmount("12,3")).toBe(1230);
    expect(parseAmount("1.234")).toBeNull();
    expect(parseAmount("oops")).toBeNull();
    expect(validDate("2026-02-30")).toBe(false);
    expect(validDate("2026-02-28")).toBe(true);
  });
  it("uses an explicit total, recognizes dates and leaves ambiguous input for correction", () => {
    expect(parseReceipt("Corner Coffee\n24/12/2026\nSubtotal R 99.00\nVAT R 3.00\nTOTAL R 102.00")).toEqual({ merchant: "Corner Coffee", amount: "102.00", date: "2026-12-24", category: "Food & drink", ambiguous: false });
    expect(parseReceipt("Corner Coffee\n12/11/2026\nTOTAL R 15.00\nTOTAL R 19.00").amount).toBe("");
    expect(parseReceipt("Corner Coffee\n32/12/2026\nTOTAL R 15.00").date).toBe("");
  });
  it("calculates snapshots and labels local guidance", () => {
    expect(availableBalance(10000, [{ amount: 1000, addedAt: 3 }, { amount: 2000, addedAt: 5 }], 4)).toBe(8000);
    expect(localInsights(0, [], null)[0]).toContain("No expenses");
    expect(localInsights(1000, [{ category: "Groceries", amount: 1000 }], -100)[2]).toContain("negative");
  });
});

describe("private Convex finance", () => {
  it("requires authentication and isolates users", async () => {
    const t = convexTest(schema, modules);
    await expect(t.query(api.finance.getSettings)).rejects.toThrow("Sign in");
    const alice = t.withIdentity({ subject: "alice" });
    const bob = t.withIdentity({ subject: "bob" });
    const id = await alice.mutation(api.finance.saveExpense, base);
    await expect(bob.mutation(api.finance.deleteExpense, { id })).rejects.toThrow("not found");
    expect((await bob.query(api.finance.dashboard, { month: "2026-12" })).count).toBe(0);
    expect((await alice.query(api.finance.dashboard, { month: "2026-12" })).count).toBe(1);
  });
  it("updates summaries and balance on create, edit and delete", async () => {
    const t = convexTest(schema, modules).withIdentity({ subject: "alice" });
    await t.mutation(api.finance.saveSettings, { balance: 10000 });
    const id = await t.mutation(api.finance.saveExpense, base);
    expect((await t.query(api.finance.dashboard, { month: "2026-12" })).available).toBe(8750);
    await t.mutation(api.finance.saveExpense, { ...base, id, amount: 2000, category: "Transport" });
    const changed = await t.query(api.finance.dashboard, { month: "2026-12" });
    expect(changed.total).toBe(2000);
    expect(changed.available).toBe(8000);
    expect(changed.categories).toEqual([{ category: "Transport", amount: 2000 }]);
    await t.mutation(api.finance.deleteExpense, { id });
    expect((await t.query(api.finance.dashboard, { month: "2026-12" })).available).toBe(10000);
    expect((await t.query(api.finance.dashboard, { month: "2026-12" })).count).toBe(0);
  });
  it("does not reinterpret recorded amounts when changing currency", async () => {
    const t = convexTest(schema, modules).withIdentity({ subject: "alice" });
    await t.mutation(api.finance.saveSettings, { currency: "USD" });
    await t.mutation(api.finance.saveExpense, base);
    await expect(t.mutation(api.finance.saveSettings, { currency: "ZAR" })).rejects.toThrow("Currency cannot change");
    expect((await t.query(api.finance.getSettings)).currency).toBe("USD");
  });
});

it("removes sensitive Sentry payloads", () => {
  const event = { request: { data: "private", headers: { authorization: "private" }, cookies: "private" }, user: { id: "private" }, contexts: { merchant: "private", runtime: "node" }, extra: { amount: 100 } };
  expect(scrubEvent(event)).toEqual({ request: {}, contexts: { runtime: "node" } });
});
