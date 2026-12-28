"use client";

import { useAction } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { localInsights } from "../lib/finance";
import type { Advice } from "../lib/assistant";

type AssistantProps = {
  month: string;
  onMonth: (month: string) => void;
  consent: boolean;
  currency: string;
  totals?: { total: number; categories: { category: string; amount: number }[]; available: number | null };
  onConsent: (consent: boolean) => Promise<void>;
};

export function Assistant(props: AssistantProps) {
  return <AssistantForMonth key={props.month} {...props} />;
}

function AssistantForMonth({ month, onMonth, consent, currency, totals, onConsent }: AssistantProps) {
  const [result, setResult] = useState<Advice | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const getAdvice = useAction(api.assistant.getAdvice);
  const fallback = totals ? localInsights(totals.total, totals.categories, totals.available, currency) : [];
  return <section className="panel assistant-page">
    <div className="panel-heading"><div><h2>A little perspective<span>.</span></h2><p>Clear, grounded suggestions for your money.</p></div><span className="assistant-icon">✳</span></div>
    <div className="assistant-intro"><strong>Hey! I’m Tabby.</strong><p>I can help you notice patterns and suggest small, practical steps. I never see your receipt images, merchant names or notes.</p></div>
    <label className="filters assistant-month">Insights month<input type="month" value={month} onChange={(event) => { if (event.target.value) onMonth(event.target.value); }} /></label>
    <label className="consent"><input type="checkbox" checked={consent} onChange={async (event) => { try { await onConsent(event.target.checked); setResult(null); } catch { setError("Could not update your AI preference."); } }} /><span>Allow Tabby AI to send anonymized spending totals and categories to OpenRouter. This is optional; free quotas may apply.</span></label>
    <div className="insights"><h3>{result?.source === "ai" ? "TABBY AI" : "RULE-BASED INSIGHTS"}</h3>{result?.message && <p role="status">{result.message}</p>}{!result && !totals ? <p role="status">Loading spending for this month…</p> : (result?.insights ?? fallback).map((text) => <p key={text}>✳ <span>{text}</span></p>)}</div>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button primary" disabled={pending} onClick={async () => { setPending(true); setError(""); try { setResult(await getAdvice({ month })); } catch { setError("Could not reach Tabby right now. Try again later; the rule-based insights above are still available."); } finally { setPending(false); } }}>{pending ? "Thinking…" : result?.retryable ? "Try AI again" : "Get my insights"} <span>↗</span></button>
    <small>General budgeting information only; not financial advice. Insights use the selected month only.</small>
  </section>;
}
