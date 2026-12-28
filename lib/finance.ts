export const categories = ["Food & drink", "Groceries", "Transport", "Shopping", "Bills", "Health", "Entertainment", "Other"] as const;
export type Category = (typeof categories)[number];

export type ExpenseInput = {
  merchant: string;
  amount: number;
  category: Category;
  date: string;
  note?: string;
};

export function parseAmount(value: string): number | null {
  const cleaned = value.trim().replace(/^R\s*/i, "").replace(/\s/g, "");
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(cleaned) && !/^\d{1,3}(?:[ ,]\d{3})+(?:[.,]\d{2})?$/.test(value.trim().replace(/^R\s*/i, ""))) return null;
  const normalized = cleaned.includes(",") && !cleaned.includes(".") ? cleaned.replace(",", ".") : cleaned.replace(/,/g, "");
  const [whole, fraction = ""] = normalized.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount >= 0 && amount <= 100_000_000 ? amount : null;
}

export function formatAmount(amount: number, currency = "ZAR") {
  return new Intl.NumberFormat("en-ZA", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(amount / 100);
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function previousMonth(date: string) {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

export function addMonths(month: string, offset: number) {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function moneyInput(amount: number) {
  return (amount / 100).toFixed(2);
}

export async function collectExpensePages(fetchPage: (cursor: string | null) => Promise<{ page: ExpenseInput[]; isDone: boolean; continueCursor: string }>) {
  const expenses: ExpenseInput[] = [];
  let cursor: string | null = null;
  while (true) {
    const result = await fetchPage(cursor);
    expenses.push(...result.page);
    if (result.isDone) return expenses;
    if (!result.continueCursor || result.continueCursor === cursor) throw new Error("Could not load the next page of expenses.");
    cursor = result.continueCursor;
  }
}

export function monthlyExpenseCsv(expenses: ExpenseInput[], currency: string) {
  const header = ["Date", "Merchant", "Category", "Amount", "Currency", "Note"];
  const escape = (value: string) => {
    // Spreadsheet programs otherwise interpret user-entered text as formulas.
    const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = [...expenses].sort((a, b) => b.date.localeCompare(a.date)).map((expense) =>
    [expense.date, expense.merchant, expense.category, moneyInput(expense.amount), currency, expense.note ?? ""].map(escape).join(","));
  return `\uFEFF${[header.join(","), ...rows].join("\r\n")}\r\n`;
}

export function availableBalance(balance: number | null, expenses: { amount: number; addedAt: number }[], snapshotAt: number | null) {
  if (balance === null || snapshotAt === null) return null;
  return balance - expenses.filter((expense) => expense.addedAt > snapshotAt).reduce((total, expense) => total + expense.amount, 0);
}

export function suggestCategory(merchant: string): Category {
  const name = merchant.toLowerCase();
  if (/woolworths|checkers|pick n pay|spar|shoprite|grocery|supermarket/.test(name)) return "Groceries";
  if (/uber|bolt|fuel|petrol|parking|transport|shell|engen/.test(name)) return "Transport";
  if (/coffee|restaurant|cafe|food|kfc|mcdonald|nando|pizza/.test(name)) return "Food & drink";
  if (/pharmacy|clinic|dis.chem|doctor|health/.test(name)) return "Health";
  if (/electric|water|internet|airtime|vodacom|mtn|telkom/.test(name)) return "Bills";
  return "Other";
}

export type ReceiptSuggestion = { merchant: string; amount: string; date: string; category: Category; ambiguous: boolean; file?: File };

export function parseReceipt(text: string): ReceiptSuggestion {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const merchant = lines.find((line) => /[a-z]{3}/i.test(line) && !/receipt|invoice|tax|total|date|cashier|www\.|tel[: ]|vat/i.test(line) && line.length <= 55) ?? "";
  const numbers = /(?:R\s*|[$£€]\s*)?(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2}))/gi;
  const score = (line: string) => /grand\s*total|balance\s*due|amount\s*due|total\s*due/i.test(line) ? 4 : /\btotal\b/i.test(line) ? 3 : /\bamount\b/i.test(line) ? 2 : 0;
  const candidates = lines.flatMap((line) => [...line.matchAll(numbers)].map((match) => ({ line, value: match[1], score: score(line) }))).filter(({ line }) => !/subtotal|sub total|vat|tax|change|cash|tender|discount/i.test(line));
  const strongest = Math.max(0, ...candidates.map((candidate) => candidate.score));
  const best = candidates.filter((candidate) => candidate.score === strongest);
  const unique = [...new Set(best.map((candidate) => candidate.value))];
  const amount = strongest > 0 && unique.length === 1 ? unique[0] : "";
  const dateLine = lines.find((line) => /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/.test(line));
  const match = dateLine?.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  let date = "";
  if (match) {
    const [year, month, day] = match[1] ? [match[1], match[2], match[3]] : [match[6].length === 2 ? `20${match[6]}` : match[6], match[5], match[4]];
    const value = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    if (validDate(value)) date = value;
  }
  return { merchant, amount: amount ? amount.replace(/[ ,]/g, "").replace(",", ".") : "", date, category: suggestCategory(merchant), ambiguous: !amount || !date || !merchant };
}

export function localInsights(total: number, categories: { category: string; amount: number }[], balance: number | null, currency = "ZAR") {
  const result: string[] = [];
  if (total === 0) return ["No expenses in this period yet. Start with one receipt or manual entry to see your spending patterns."];
  result.push(`You recorded ${formatAmount(total, currency)} in this period.`);
  const top = [...categories].sort((a, b) => b.amount - a.amount)[0];
  if (top) result.push(`${top.category} is your largest category at ${formatAmount(top.amount, currency)} (${Math.round(top.amount / total * 100)}%). Review it for easy-to-control purchases.`);
  if (balance !== null && balance < 0) result.push("Your available balance is negative. Consider reviewing upcoming expenses before spending more.");
  else if (balance !== null && total > 0) result.push(`You have ${formatAmount(balance, currency)} remaining against your latest balance snapshot.`);
  return result;
}
