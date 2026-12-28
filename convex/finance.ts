import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { categoryValidator } from "./schema";
import { paginationOptsValidator } from "convex/server";
import { validDate } from "../lib/finance";

const expenseValidator = v.object({ _id: v.id("expenses"), _creationTime: v.number(), userId: v.string(), merchant: v.string(), amount: v.number(), category: categoryValidator, date: v.string(), note: v.optional(v.string()), receipt: v.optional(v.id("_storage")), addedAt: v.number(), month: v.string() });
const settingsValidator = v.object({ currency: v.string(), balance: v.optional(v.number()), snapshotAt: v.optional(v.number()), aiConsent: v.boolean() });
const inputValidator = { merchant: v.string(), amount: v.number(), category: categoryValidator, date: v.string(), note: v.optional(v.string()), receipt: v.optional(v.id("_storage")) };

async function user(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Sign in to continue.");
  return identity.subject;
}

async function settingsFor(ctx: QueryCtx | MutationCtx, userId: string) {
  return (await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique()) ?? { currency: "ZAR", aiConsent: false, balance: undefined, snapshotAt: undefined, spentSince: undefined };
}

function validateExpense(input: { merchant: string; amount: number; date: string; note?: string }) {
  if (!input.merchant.trim() || input.merchant.length > 100 || (input.note?.length ?? 0) > 300) throw new Error("Enter a merchant (up to 100 characters) and a note up to 300 characters.");
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000) throw new Error("Enter an amount greater than zero and below 1,000,000.");
  if (!validDate(input.date)) throw new Error("Enter a valid date.");
}

async function updateSummary(ctx: MutationCtx, userId: string, month: string, category: string, amount: number, count: number) {
  const current = await ctx.db.query("summaries").withIndex("by_user_month", (q) => q.eq("userId", userId).eq("month", month)).unique();
  if (!current) {
    if (count < 0) return;
    await ctx.db.insert("summaries", { userId, month, total: amount, count, categories: { [category]: amount } });
    return;
  }
  const categories = { ...current.categories, [category]: (current.categories[category] ?? 0) + amount };
  if (categories[category] === 0) delete categories[category];
  await ctx.db.patch("summaries", current._id, { total: current.total + amount, count: current.count + count, categories });
}

export const getSettings = query({
  args: {}, returns: settingsValidator,
  handler: async (ctx) => {
    const settings = await settingsFor(ctx, await user(ctx));
    return { currency: settings.currency, balance: settings.balance, snapshotAt: settings.snapshotAt, aiConsent: settings.aiConsent };
  },
});

export const saveSettings = mutation({
  args: { currency: v.optional(v.string()), balance: v.optional(v.number()), aiConsent: v.optional(v.boolean()) }, returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    if (args.balance !== undefined && (!Number.isSafeInteger(args.balance) || Math.abs(args.balance) > 100_000_000)) throw new Error("Enter a valid balance.");
    if (args.currency !== undefined && !["ZAR", "USD", "EUR", "GBP"].includes(args.currency)) throw new Error("Choose a supported currency.");
    const current = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (args.currency !== undefined && args.currency !== (current?.currency ?? "ZAR")) {
      const existing = await ctx.db.query("expenses").withIndex("by_user_added", (q) => q.eq("userId", userId)).first();
      if (existing) throw new Error("Currency cannot change after expenses are recorded.");
    }
    const patch = { ...(args.currency !== undefined ? { currency: args.currency } : {}), ...(args.balance !== undefined ? { balance: args.balance, snapshotAt: Math.max(Date.now(), (current?.snapshotAt ?? 0) + 1), spentSince: 0 } : {}), ...(args.aiConsent !== undefined ? { aiConsent: args.aiConsent } : {}) };
    if (current) await ctx.db.patch("settings", current._id, patch);
    else await ctx.db.insert("settings", { userId, currency: "ZAR", aiConsent: false, ...patch });
    return null;
  },
});

export const listExpenses = query({
  args: { paginationOpts: paginationOptsValidator, month: v.optional(v.string()), category: v.optional(categoryValidator) },
  returns: v.object({ page: v.array(expenseValidator), isDone: v.boolean(), continueCursor: v.string(), splitCursor: v.optional(v.union(v.string(), v.null())), pageStatus: v.optional(v.union(v.literal("SplitRecommended"), v.literal("SplitRequired"), v.null())) }),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    if (args.month && !/^\d{4}-\d{2}$/.test(args.month)) throw new Error("Invalid month.");
    const base = args.category ? ctx.db.query("expenses").withIndex("by_user_category", (q) => q.eq("userId", userId).eq("category", args.category!)) : args.month ? ctx.db.query("expenses").withIndex("by_user_month", (q) => q.eq("userId", userId).eq("month", args.month!)) : ctx.db.query("expenses").withIndex("by_user_added", (q) => q.eq("userId", userId));
    return args.month && args.category ? base.filter((q) => q.eq(q.field("month"), args.month!)).order("desc").paginate(args.paginationOpts) : base.order("desc").paginate(args.paginationOpts);
  },
});

export const exportExpenses = query({
  args: { paginationOpts: paginationOptsValidator, month: v.string() },
  returns: v.object({ page: v.array(v.object({ merchant: v.string(), amount: v.number(), category: categoryValidator, date: v.string(), note: v.optional(v.string()) })), isDone: v.boolean(), continueCursor: v.string(), splitCursor: v.optional(v.union(v.string(), v.null())), pageStatus: v.optional(v.union(v.literal("SplitRecommended"), v.literal("SplitRequired"), v.null())) }),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(args.month)) throw new Error("Invalid month.");
    const result = await ctx.db.query("expenses").withIndex("by_user_month", (q) => q.eq("userId", userId).eq("month", args.month)).order("desc").paginate(args.paginationOpts);
    return { ...result, page: result.page.map(({ merchant, amount, category, date, note }) => ({ merchant, amount, category, date, ...(note === undefined ? {} : { note }) })) };
  },
});

export const dashboard = query({
  args: { month: v.string() }, returns: v.object({ total: v.number(), count: v.number(), categories: v.array(v.object({ category: v.string(), amount: v.number() })), available: v.union(v.number(), v.null()), recent: v.array(expenseValidator) }),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    if (!/^\d{4}-\d{2}$/.test(args.month)) throw new Error("Invalid month.");
    const summary = await ctx.db.query("summaries").withIndex("by_user_month", (q) => q.eq("userId", userId).eq("month", args.month)).unique();
    const settings = await settingsFor(ctx, userId);
    let available: number | null = null;
    if (settings.balance !== undefined && settings.snapshotAt !== undefined) {
      available = settings.balance - (settings.spentSince ?? 0);
    }
    const recent = await ctx.db.query("expenses").withIndex("by_user_added", (q) => q.eq("userId", userId)).order("desc").take(5);
    return { total: summary?.total ?? 0, count: summary?.count ?? 0, categories: Object.entries(summary?.categories ?? {}).map(([category, amount]) => ({ category, amount })), available, recent };
  },
});

export const saveExpense = mutation({
  args: { id: v.optional(v.id("expenses")), ...inputValidator }, returns: v.id("expenses"),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    validateExpense(args);
    const prior = args.id ? await ctx.db.get("expenses", args.id) : null;
    if (args.id && (!prior || prior.userId !== userId)) throw new Error("Expense not found.");
    if (args.receipt) {
      const upload = await ctx.db.query("uploads").withIndex("by_storage", (q) => q.eq("storageId", args.receipt!)).unique();
      if (!upload || upload.userId !== userId) throw new Error("Receipt image not found.");
      const metadata = await ctx.db.system.get(args.receipt);
      if (!metadata || !["image/jpeg", "image/png", "image/webp"].includes(metadata.contentType ?? "") || metadata.size > 10 * 1024 * 1024) throw new Error("Receipt image is invalid or too large.");
    }
    const data = { merchant: args.merchant, amount: args.amount, category: args.category, date: args.date, note: args.note, receipt: args.receipt };
    const month = args.date.slice(0, 7);
    const currentSettings = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (prior) {
      if (prior.receipt && prior.receipt !== args.receipt) await ctx.storage.delete(prior.receipt);
      await ctx.db.patch("expenses", prior._id, { ...data, month });
      await updateSummary(ctx, userId, prior.month, prior.category, -prior.amount, -1);
      await updateSummary(ctx, userId, month, args.category, args.amount, 1);
      if (currentSettings?.snapshotAt !== undefined && prior.addedAt > currentSettings.snapshotAt) await ctx.db.patch("settings", currentSettings._id, { spentSince: (currentSettings.spentSince ?? 0) - prior.amount + args.amount });
      return prior._id;
    }
    const expenseId = await ctx.db.insert("expenses", { ...data, userId, month, addedAt: Math.max(Date.now(), (currentSettings?.snapshotAt ?? 0) + 1) });
    await updateSummary(ctx, userId, month, args.category, args.amount, 1);
    if (currentSettings?.snapshotAt !== undefined) await ctx.db.patch("settings", currentSettings._id, { spentSince: (currentSettings.spentSince ?? 0) + args.amount });
    return expenseId;
  },
});

export const deleteExpense = mutation({
  args: { id: v.id("expenses") }, returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    const expense = await ctx.db.get("expenses", args.id);
    if (!expense || expense.userId !== userId) throw new Error("Expense not found.");
    if (expense.receipt) await ctx.storage.delete(expense.receipt);
    await ctx.db.delete("expenses", args.id);
    await updateSummary(ctx, userId, expense.month, expense.category, -expense.amount, -1);
    const settings = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (settings?.snapshotAt !== undefined && expense.addedAt > settings.snapshotAt) await ctx.db.patch("settings", settings._id, { spentSince: (settings.spentSince ?? 0) - expense.amount });
    return null;
  },
});

export const uploadReceipt = mutation({
  args: {}, returns: v.string(),
  handler: async (ctx) => { await user(ctx); return ctx.storage.generateUploadUrl(); },
});

export const claimReceipt = mutation({
  args: { id: v.id("_storage") }, returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    const metadata = await ctx.db.system.get(args.id);
    if (!metadata || !["image/jpeg", "image/png", "image/webp"].includes(metadata.contentType ?? "") || metadata.size > 10 * 1024 * 1024) throw new Error("Receipt image is invalid or too large.");
    const existing = await ctx.db.query("uploads").withIndex("by_storage", (q) => q.eq("storageId", args.id)).unique();
    if (existing) throw new Error("Receipt already registered.");
    await ctx.db.insert("uploads", { userId, storageId: args.id });
    return null;
  },
});

export const receiptUrl = query({
  args: { id: v.id("expenses") }, returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const userId = await user(ctx);
    const expense = await ctx.db.get("expenses", args.id);
    if (!expense || expense.userId !== userId) throw new Error("Expense not found.");
    return expense.receipt ? ctx.storage.getUrl(expense.receipt) : null;
  },
});
