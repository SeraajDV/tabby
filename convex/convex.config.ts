import { defineApp } from "convex/server";
import { v } from "convex/values";
import agent from "@convex-dev/agent/convex.config";
import rateLimiter from "@convex-dev/rate-limiter/convex.config";

const app = defineApp({ env: { OPENROUTER_API_KEY: v.optional(v.string()), CLERK_JWT_ISSUER_DOMAIN: v.optional(v.string()) } });
app.use(agent);
app.use(rateLimiter);
export default app;
