import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

export const context = internalQuery({
  args: { month: v.string() },
  returns: v.object({ total: v.number(), categories: v.array(v.object({ category: v.string(), amount: v.number() })), balance: v.union(v.number(), v.null()), currency: v.string(), consent: v.boolean() }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in to continue.");
    if (!/^\d{4}-\d{2}$/.test(args.month)) throw new Error("Invalid month.");
    const userId = identity.subject;
    const summary = await ctx.db.query("summaries").withIndex("by_user_month", (q) => q.eq("userId", userId).eq("month", args.month)).unique();
    const settings = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    let balance: number | null = null;
    if (settings?.balance !== undefined && settings.snapshotAt !== undefined) {
      balance = settings.balance - (settings.spentSince ?? 0);
    }
    return { total: summary?.total ?? 0, categories: Object.entries(summary?.categories ?? {}).map(([category, amount]) => ({ category, amount })), balance, currency: settings?.currency ?? "ZAR", consent: settings?.aiConsent ?? false };
  },
});

export const getThread = internalMutation({
  args: { threadId: v.string() }, returns: v.string(),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in to continue.");
    const current = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", identity.subject)).unique();
    if (!current?.aiConsent) throw new Error("AI consent is required.");
    if (current.threadId) return current.threadId;
    await ctx.db.patch("settings", current._id, { threadId: args.threadId });
    return args.threadId;
  },
});

export const thread = internalQuery({
  args: {}, returns: v.union(v.string(), v.null()),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in to continue.");
    const settings = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", identity.subject)).unique();
    return settings?.aiConsent ? settings.threadId ?? null : null;
  },
});
