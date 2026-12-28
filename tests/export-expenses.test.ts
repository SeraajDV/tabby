// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportExpenses } from "../components/ExportExpenses";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("convex/react", () => ({ useConvex: () => ({ query }) }));

describe("monthly CSV download", () => {
  let container: HTMLDivElement;
  let root: Root;
  let downloads: { filename: string; href: string; blob: Blob }[];
  const createObjectURL = vi.fn();
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    downloads = [];
    createObjectURL.mockImplementation((blob: Blob) => {
      const href = `blob:download-${downloads.length}`;
      downloads.push({ filename: "", href, blob });
      return href;
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      const download = downloads.find((item) => item.href === this.href);
      if (download) download.filename = this.download;
      expect(this.isConnected).toBe(true);
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function render(month = "2026-12") {
    act(() => root.render(createElement(ExportExpenses, { month, currency: "USD" })));
  }

  function button() { return container.querySelector("button")!; }

  function readBlob(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
  }

  it("downloads a complete monthly CSV, then revokes the temporary URL", async () => {
    query.mockResolvedValueOnce({ page: [{ merchant: "First", amount: 1250, category: "Groceries", date: "2026-12-01" }], isDone: false, continueCursor: "next" });
    query.mockResolvedValueOnce({ page: [{ merchant: "Second", amount: 200, category: "Transport", date: "2026-12-02" }], isDone: true, continueCursor: "end" });
    render();
    await act(async () => button().click());
    expect(query).toHaveBeenNthCalledWith(1, expect.anything(), { month: "2026-12", paginationOpts: { numItems: 100, cursor: null } });
    expect(query).toHaveBeenNthCalledWith(2, expect.anything(), { month: "2026-12", paginationOpts: { numItems: 100, cursor: "next" } });
    expect(downloads[0].filename).toBe("tabby-expenses-2026-12.csv");
    expect(downloads[0].blob.type).toBe("text/csv;charset=utf-8");
    expect(await readBlob(downloads[0].blob)).toContain("2026-12-02,Second,Transport,2.00,USD,\r\n2026-12-01,First,Groceries,12.50,USD,\r\n");
    expect(container.querySelector("a")).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    expect(revokeObjectURL).toHaveBeenCalledWith(downloads[0].href);
  });

  it("downloads headers for an empty month and reports failures without offering a false download", async () => {
    query.mockResolvedValueOnce({ page: [], isDone: true, continueCursor: "end" });
    render("2026-10");
    await act(async () => button().click());
    expect(downloads[0].filename).toBe("tabby-expenses-2026-10.csv");
    expect(await readBlob(downloads[0].blob)).toBe("Date,Merchant,Category,Amount,Currency,Note\r\n");
    query.mockRejectedValueOnce(new Error("offline"));
    await act(async () => button().click());
    expect(container.querySelector("[role=alert]")?.textContent).toBe("Could not export expenses. Please try again.");
    expect(button().disabled).toBe(false);
    expect(downloads).toHaveLength(1);
  });

  it("disables repeated clicks while fetching and does not download a partial export", async () => {
    let rejectPage!: (error: Error) => void;
    query.mockResolvedValueOnce({ page: [{ merchant: "First", amount: 1250, category: "Groceries", date: "2026-12-01" }], isDone: false, continueCursor: "next" });
    query.mockImplementationOnce(() => new Promise((_, reject) => { rejectPage = reject; }));
    render();
    await act(async () => button().click());
    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain("Exporting");
    await act(async () => rejectPage(new Error("offline")));
    expect(button().disabled).toBe(false);
    expect(container.querySelector("[role=alert]")).not.toBeNull();
    expect(downloads).toHaveLength(0);
  });
});
