import { APICallError } from "@ai-sdk/provider";

export type Advice = { source: "ai" | "rules"; message: string | null; insights: string[]; retryable: boolean };

export const aiDisabled = "AI is off. Enable it above to send anonymized spending totals only; rule-based insights are still available.";
export const aiUnconfigured = "AI is not configured for this app right now. Rule-based insights are still available; you don’t need an API key.";

export function rules(insights: string[], message: string, retryable = false): Advice {
  return { source: "rules", message, insights, retryable };
}

export function aiLimitMessage(scope: "personal" | "shared", retryAfter?: number): string {
  const wait = retryAfter === undefined ? "Try again later" : `Try again in about ${retryDelay(retryAfter)}`;
  return scope === "personal"
    ? `You’ve reached your AI limit of five requests per hour. ${wait}; rule-based insights are still available.`
    : `Tabby’s shared AI limit was reached. ${wait}; rule-based insights are still available.`;
}

function retryDelay(milliseconds: number): string {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

export function aiProviderFailure(error: unknown): { message: string; retryable: boolean } {
  const unavailable = "The AI provider is temporarily unavailable. Try again later; rule-based insights are still available.";
  const unknown = "AI is unavailable right now. Try again later; rule-based insights are still available.";
  const seen = new Set<unknown>();
  while (error && typeof error === "object" && !seen.has(error)) {
    seen.add(error);
    if (APICallError.isInstance(error)) {
      if (error.statusCode === 429) return { message: "The AI provider’s free quota or rate limit was reached. Try again later; rule-based insights are still available.", retryable: true };
      if (error.statusCode === 401 || error.statusCode === 403) return { message: "AI is temporarily unavailable because its service connection needs attention. Rule-based insights are still available.", retryable: false };
      if (error.statusCode === 402) return { message: "The AI provider has no available free capacity for this request. Try again later; rule-based insights are still available.", retryable: true };
      if (error.statusCode === 404 || error.statusCode === 408 || (error.statusCode !== undefined && error.statusCode >= 500)) return { message: unavailable, retryable: true };
    }
    if ("name" in error && (error.name === "TimeoutError" || error.name === "AbortError")) return { message: "The AI request timed out. Try again later; rule-based insights are still available.", retryable: true };
    if ("lastError" in error && error.lastError) error = error.lastError;
    else if ("cause" in error && error.cause) error = error.cause;
    else break;
  }
  return { message: unknown, retryable: true };
}
