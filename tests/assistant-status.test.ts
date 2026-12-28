import { APICallError } from "@ai-sdk/provider";
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { aiDisabled, aiLimitMessage, aiProviderFailure, aiUnconfigured } from "../lib/assistant";

const modules = import.meta.glob("../convex/**/*.ts");

function providerError(statusCode: number) {
  return new APICallError({ message: "sensitive provider detail", url: "https://provider.example", requestBodyValues: {}, statusCode });
}

afterEach(() => vi.unstubAllEnvs());

describe("AI availability", () => {
  it("distinguishes personal and shared limits and formats retry delays", () => {
    expect(aiLimitMessage("personal", 1)).toContain("five requests per hour. Try again in about 1 minute");
    expect(aiLimitMessage("shared", 3_600_000)).toContain("shared AI limit was reached. Try again in about 1 hour");
    expect(aiLimitMessage("shared", 7_200_000)).toContain("2 hours");
    expect(aiLimitMessage("shared")).toContain("Try again later");
  });

  it("recognizes provider quota, temporary failures and service configuration errors", () => {
    expect(aiProviderFailure(providerError(429))).toMatchObject({ message: expect.stringContaining("free quota or rate limit"), retryable: true });
    expect(aiProviderFailure(providerError(503))).toMatchObject({ message: expect.stringContaining("temporarily unavailable"), retryable: true });
    expect(aiProviderFailure(providerError(408))).toMatchObject({ message: expect.stringContaining("temporarily unavailable"), retryable: true });
    expect(aiProviderFailure(providerError(402))).toMatchObject({ message: expect.stringContaining("no available free capacity"), retryable: true });
    expect(aiProviderFailure(providerError(401))).toMatchObject({ message: expect.stringContaining("connection needs attention"), retryable: false });
    expect(aiProviderFailure(providerError(403))).toMatchObject({ message: expect.stringContaining("connection needs attention"), retryable: false });
    expect(aiProviderFailure(new Error("sensitive provider detail"))).toMatchObject({ message: expect.stringContaining("Try again later"), retryable: true });
  });

  it("finds wrapped errors without exposing provider details and handles timeouts", () => {
    expect(aiProviderFailure({ lastError: { cause: providerError(429) } })).toMatchObject({ message: expect.stringContaining("free quota"), retryable: true });
    expect(aiProviderFailure({ name: "TimeoutError" })).toMatchObject({ message: expect.stringContaining("timed out"), retryable: true });
    const cycle: { cause?: unknown } = {};
    cycle.cause = cycle;
    expect(aiProviderFailure(cycle).message).not.toContain("sensitive");
  });

  it("returns rule-based insights for opt-out and missing configuration without exposing a key", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const t = convexTest(schema, modules).withIdentity({ subject: "alice" });
    expect(await t.action(api.assistant.getAdvice, { month: "2026-12" })).toMatchObject({ source: "rules", message: aiDisabled, retryable: false, insights: [expect.stringContaining("No expenses")] });
    await t.mutation(api.finance.saveSettings, { aiConsent: true });
    expect(await t.action(api.assistant.getAdvice, { month: "2026-12" })).toMatchObject({ source: "rules", message: aiUnconfigured, retryable: false, insights: [expect.stringContaining("No expenses")] });
  });
});
