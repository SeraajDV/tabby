// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Assistant } from "../components/Assistant";

const { getAdvice } = vi.hoisted(() => ({ getAdvice: vi.fn() }));
vi.mock("convex/react", () => ({ useAction: () => getAdvice }));

const totals = (total: number) => ({ total, categories: [], available: null });
const response = (insight: string) => ({ source: "ai" as const, message: null, insights: [insight], retryable: false });

describe("Tabby AI month selection", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    getAdvice.mockReset();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  const onConsent = vi.fn<(consent: boolean) => Promise<void>>().mockResolvedValue(undefined);

  function render(month: string, onMonth = vi.fn(), spending: ReturnType<typeof totals> | null = totals(0)) {
    act(() => root.render(createElement(Assistant, { month, onMonth, consent: true, currency: "ZAR", totals: spending ?? undefined, onConsent })));
  }

  function input() { return container.querySelector<HTMLInputElement>("input[type=month]")!; }
  function button() { return container.querySelector("button")!; }
  function changeMonth(value: string) {
    const element = input();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => { setter.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); });
  }

  it("shows the selected month and ignores an empty month while editing", () => {
    const onMonth = vi.fn();
    render("2026-12", onMonth);
    expect(input().value).toBe("2026-12");
    changeMonth("");
    expect(onMonth).not.toHaveBeenCalled();
    changeMonth("2026-11");
    expect(onMonth).toHaveBeenCalledWith("2026-11");
  });

  it("requests the selected month and clears prior advice when it changes", async () => {
    getAdvice.mockResolvedValueOnce(response("December advice")).mockResolvedValueOnce(response("November advice"));
    render("2026-12");
    await act(async () => button().click());
    expect(getAdvice).toHaveBeenLastCalledWith({ month: "2026-12" });
    expect(container.textContent).toContain("December advice");
    render("2026-11");
    expect(container.textContent).not.toContain("December advice");
    expect(container.textContent).toContain("No expenses in this period yet");
    await act(async () => button().click());
    expect(getAdvice).toHaveBeenLastCalledWith({ month: "2026-11" });
    expect(container.textContent).toContain("November advice");
  });

  it("does not show advice from a late request for a previous month", async () => {
    let resolve!: (value: ReturnType<typeof response>) => void;
    getAdvice.mockImplementationOnce(() => new Promise<ReturnType<typeof response>>((done) => { resolve = done; }));
    render("2026-12");
    await act(async () => button().click());
    expect(button().disabled).toBe(true);
    render("2026-11");
    expect(button().disabled).toBe(false);
    await act(async () => resolve(response("Late December advice")));
    expect(container.textContent).not.toContain("Late December advice");
  });

  it("shows loading instead of empty spending while totals are unavailable", () => {
    render("2026-12", vi.fn(), null);
    expect(container.querySelector("[role=status]")?.textContent).toBe("Loading spending for this month…");
    expect(container.textContent).not.toContain("No expenses");
    render("2026-12", vi.fn(), totals(1250));
    expect(container.querySelector("[role=status]")).toBeNull();
    expect(container.textContent).toContain("You recorded");
  });

  it("explains a provider quota, keeps rule-based insights and offers retry", async () => {
    getAdvice.mockResolvedValueOnce({ source: "rules", message: "The AI provider’s free quota was reached. Try again later.", insights: ["Local advice"], retryable: true });
    render("2026-12");
    await act(async () => button().click());
    expect(container.querySelector("[role=status]")?.textContent).toContain("Try again later");
    expect(container.textContent).toContain("Local advice");
    expect(button().textContent).toContain("Try AI again");
    expect(container.textContent).not.toContain("No expenses");
  });

  it("does not offer an AI retry when the app is unconfigured", async () => {
    getAdvice.mockResolvedValueOnce({ source: "rules", message: "AI is not configured for this app right now.", insights: ["Local advice"], retryable: false });
    render("2026-12");
    await act(async () => button().click());
    expect(container.querySelector("[role=status]")?.textContent).toContain("not configured");
    expect(button().textContent).toContain("Get my insights");
  });
});
