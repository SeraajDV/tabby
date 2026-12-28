"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { env } from "./_generated/server";
import { Agent } from "@convex-dev/agent";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { RateLimiter, HOUR } from "@convex-dev/rate-limiter";
import { localInsights } from "../lib/finance";
import { aiDisabled, aiLimitMessage, aiProviderFailure, aiUnconfigured, rules, type Advice } from "../lib/assistant";

const limiter = new RateLimiter(components.rateLimiter, { tabby: { kind: "fixed window", rate: 5, period: HOUR }, globalMinute: { kind: "fixed window", rate: 15, period: 60_000 }, globalDay: { kind: "fixed window", rate: 40, period: HOUR * 24 } });

export const getAdvice = action({
  args: { month: v.string() },
  returns: v.object({ source: v.union(v.literal("ai"), v.literal("rules")), message: v.union(v.string(), v.null()), insights: v.array(v.string()), retryable: v.boolean() }),
  handler: async (ctx, args): Promise<Advice> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in to continue.");
    const data = await ctx.runQuery(internal.insights.context, { month: args.month });
    const fallback = localInsights(data.total, data.categories, data.balance, data.currency);
    if (!data.consent) return rules(fallback, aiDisabled);
    if (!env.OPENROUTER_API_KEY) return rules(fallback, aiUnconfigured);
    const limit = await limiter.limit(ctx, "tabby", { key: identity.subject, throws: false });
    if (!limit.ok) return rules(fallback, aiLimitMessage("personal", limit.retryAfter), true);
    const globalMinute = await limiter.limit(ctx, "globalMinute", { throws: false });
    const globalDay = await limiter.limit(ctx, "globalDay", { throws: false });
    if (!globalMinute.ok || !globalDay.ok) {
      const delays = [!globalMinute.ok ? globalMinute.retryAfter : undefined, !globalDay.ok ? globalDay.retryAfter : undefined].filter((delay) => delay !== undefined);
      return rules(fallback, aiLimitMessage("shared", delays.length ? Math.max(...delays) : undefined), true);
    }
    try {
      const agent = new Agent(components.agent, { name: "Tabby", languageModel: createOpenRouter({ apiKey: env.OPENROUTER_API_KEY })("openrouter/free"), instructions: "You are Tabby, a friendly budgeting assistant. Give three brief, concrete suggestions grounded in the supplied anonymized numbers only. Never make up spending, guarantees, investments or tax advice. No markdown headings." });
      const prompt = `Period: ${args.month}. Currency: ${data.currency}. Spending total in minor units: ${data.total}. Available balance in minor units: ${data.balance ?? "not set"}. Category totals in minor units: ${JSON.stringify(data.categories)}.`;
      let threadId = await ctx.runQuery(internal.insights.thread, {});
      if (!threadId) {
        const { threadId: candidate } = await agent.createThread(ctx, { userId: identity.subject });
        threadId = await ctx.runMutation(internal.insights.getThread, { threadId: candidate });
      }
      const result = await agent.generateText(ctx, { userId: identity.subject, threadId }, { prompt, maxOutputTokens: 220, maxRetries: 0, abortSignal: AbortSignal.timeout(15000) }, { contextOptions: { recentMessages: 0 }, storageOptions: { saveMessages: "promptAndOutput" } });
      if (!result.text.trim()) return rules(fallback, "AI returned no advice this time. Try again later; rule-based insights are still available.", true);
      return { source: "ai", message: null, insights: result.text.trim().split(/\n+/).filter(Boolean).slice(0, 4), retryable: false };
    } catch (error) {
      console.warn("Tabby AI unavailable", error instanceof Error ? error.name : "UnknownError");
      const failure = aiProviderFailure(error);
      return rules(fallback, failure.message, failure.retryable);
    }
  },
});
