"use client";

import { useConvex } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { collectExpensePages, monthlyExpenseCsv } from "../lib/finance";

export function ExportExpenses({ month, currency }: { month: string; currency: string }) {
  const client = useConvex();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setPending(true);
    setError("");
    try {
      const expenses = await collectExpensePages((cursor) => client.query(api.finance.exportExpenses, { month, paginationOpts: { numItems: 100, cursor } }));
      const url = URL.createObjectURL(new Blob([monthlyExpenseCsv(expenses, currency)], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      try {
        link.href = url;
        link.download = `tabby-expenses-${month}.csv`;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setError("Could not export expenses. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <div className="export-expenses">
    <button type="button" className="button secondary" onClick={download} disabled={pending} title="Export all expenses for the selected month, regardless of the category filter">{pending ? "Exporting…" : "Export CSV"} <span aria-hidden="true">↓</span></button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
