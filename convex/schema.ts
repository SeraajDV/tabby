import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const categoryValidator = v.union(v.literal("Food & drink"), v.literal("Groceries"), v.literal("Transport"), v.literal("Shopping"), v.literal("Bills"), v.literal("Health"), v.literal("Entertainment"), v.literal("Other"));

export default defineSchema({
  settings: defineTable({
    userId: v.string(), currency: v.string(), balance: v.optional(v.number()), snapshotAt: v.optional(v.number()), spentSince: v.optional(v.number()), aiConsent: v.boolean(), threadId: v.optional(v.string()),
  }).index("by_user", ["userId"]),
  expenses: defineTable({
    userId: v.string(), merchant: v.string(), amount: v.number(), category: categoryValidator, date: v.string(), note: v.optional(v.string()), receipt: v.optional(v.id("_storage")), addedAt: v.number(), month: v.string(),
  }).index("by_user_added", ["userId", "addedAt"]).index("by_user_month", ["userId", "month"]).index("by_user_category", ["userId", "category"]),
  summaries: defineTable({
    userId: v.string(), month: v.string(), total: v.number(), count: v.number(), categories: v.record(v.string(), v.number()),
  }).index("by_user_month", ["userId", "month"]),
  uploads: defineTable({ userId: v.string(), storageId: v.id("_storage") }).index("by_storage", ["storageId"]).index("by_user", ["userId"]),
});
