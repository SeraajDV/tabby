import { describe, expect, it } from "vitest";
import { availableBalance, collectExpensePages, localInsights, monthlyExpenseCsv, parseAmount, parseReceipt, validDate } from "../lib/finance";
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
  it("exports sorted monthly expenses as CSV with exact amounts and spreadsheet-safe text", () => {
    const header = "\uFEFFDate,Merchant,Category,Amount,Currency,Note\r\n";
    expect(monthlyExpenseCsv([], "ZAR")).toBe(header);
    expect(monthlyExpenseCsv([
      { ...base, merchant: 'Shop, "Central"', amount: 1, note: "line 1\nline 2" },
      { ...base, merchant: "=SUM(1,2)", amount: 123456, date: "2026-12-25", note: " \t+cmd" },
      { ...base, merchant: "-42", date: "2026-12-25" },
      { ...base, merchant: "@shop", date: "2026-12-23", note: "plain" },
    ], "USD")).toBe(`${header}2026-12-25,"'=SUM(1,2)",Groceries,1234.56,USD,' \t+cmd\r\n2026-12-25,'-42,Groceries,12.50,USD,\r\n2026-12-24,"Shop, ""Central""",Groceries,0.01,USD,"line 1\nline 2"\r\n2026-12-23,'@shop,Groceries,12.50,USD,plain\r\n`);
  });
  it("collects all expense pages and refuses to repeat a cursor", async () => {
    const fetchPage = async (cursor: string | null) => cursor === null
      ? { page: [base], isDone: false, continueCursor: "second" }
      : { page: [{ ...base, amount: 500 }], isDone: true, continueCursor: "end" };
    expect(await collectExpensePages(fetchPage)).toEqual([base, { ...base, amount: 500 }]);
    await expect(collectExpensePages(async () => ({ page: [], isDone: false, continueCursor: "" }))).rejects.toThrow("next page");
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
  it("exports only the selected user's month across pages without exposing private fields", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: "alice" });
    const bob = t.withIdentity({ subject: "bob" });
    const opts = { numItems: 1, cursor: null };
    await expect(t.query(api.finance.exportExpenses, { month: "2026-12", paginationOpts: opts })).rejects.toThrow("Sign in");
    await expect(alice.query(api.finance.exportExpenses, { month: "2026-13", paginationOpts: opts })).rejects.toThrow("Invalid month");
    await alice.mutation(api.finance.saveExpense, { ...base, note: "private note" });
    await alice.mutation(api.finance.saveExpense, { ...base, merchant: "Later", date: "2026-12-25", category: "Transport" });
    await alice.mutation(api.finance.saveExpense, { ...base, date: "2026-11-24" });
    await bob.mutation(api.finance.saveExpense, { ...base, merchant: "Bob" });
    const first = await alice.query(api.finance.exportExpenses, { month: "2026-12", paginationOpts: opts });
    expect(first.page).toEqual([{ merchant: "Later", amount: 1250, category: "Transport", date: "2026-12-25" }]);
    expect(first.isDone).toBe(false);
    const second = await alice.query(api.finance.exportExpenses, { month: "2026-12", paginationOpts: { ...opts, cursor: first.continueCursor } });
    expect(second.page).toEqual([{ ...base, note: "private note" }]);
    expect(second.isDone).toBe(false);
    const last = await alice.query(api.finance.exportExpenses, { month: "2026-12", paginationOpts: { ...opts, cursor: second.continueCursor } });
    expect(last.page).toEqual([]);
    expect(last.isDone).toBe(true);
    expect((await bob.query(api.finance.exportExpenses, { month: "2026-12", paginationOpts: opts })).page).toEqual([{ ...base, merchant: "Bob" }]);
    expect((await alice.query(api.finance.exportExpenses, { month: "2026-10", paginationOpts: opts })).page).toEqual([]);
  });
});

it("removes sensitive Sentry payloads", () => {
  const event = { request: { data: "private", headers: { authorization: "private" }, cookies: "private" }, user: { id: "private" }, contexts: { merchant: "private", runtime: "node" }, extra: { amount: 100 } };
  expect(scrubEvent(event)).toEqual({ request: {}, contexts: { runtime: "node" } });
});
