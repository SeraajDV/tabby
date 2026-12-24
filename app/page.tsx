"use client";

import { Authenticated, Unauthenticated, useMutation, usePaginatedQuery, useQuery, useAction } from "convex/react";
import { SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useRef, useState } from "react";
import Image from "next/image";
import { addMonths, categories, formatAmount, localInsights, moneyInput, parseAmount, parseReceipt, suggestCategory, today, type Category, type ExpenseInput, type ReceiptSuggestion } from "@/lib/finance";

type Expense = ExpenseInput & { _id: Id<"expenses">; receipt?: Id<"_storage"> };
type View = "Overview" | "Expenses" | "Scan receipt" | "Tabby AI";
const nav = [{ label: "Overview", icon: "◫" }, { label: "Expenses", icon: "▤" }, { label: "Scan receipt", icon: "⌁" }, { label: "Tabby AI", icon: "✳" }] as const;

export default function Home() {
  return <><Unauthenticated><Landing /></Unauthenticated><Authenticated><Dashboard /></Authenticated></>;
}

function Landing() {
  return <main className="landing"><div className="landing-inner"><Brand /><div className="landing-content"><div><div className="eyebrow"><span /> YOUR MONEY, LESS MYSTERY.</div><h1>Make sense<br />of your <em>cents.</em></h1><p>Meet Tabby. The little home for your receipts, expenses and better money habits.</p><div className="landing-actions"><SignUpButton mode="modal"><button className="button primary">Get started <span>↗</span></button></SignUpButton><SignInButton mode="modal"><button className="button secondary">I already have an account</button></SignInButton></div></div><div className="landing-card"><span className="sticker">✳</span><small>YOUR MONEY, IN ONE PLACE.</small><strong>Small steps.<br />Big difference.</strong><p>Track it. Scan it. Understand it.</p><div className="landing-lines"><i /><i /><i /><i /><i /></div></div></div><div className="landing-footer">BUILT FOR REAL LIFE. NOT SPREADSHEETS. <span>01 / TABBY</span></div></div></main>;
}

function Brand() { return <div className="brand"><span className="brand-mark">t<span>.</span></span><span>tabby<span>.</span><small>MAKE EVERY CENT COUNT.</small></span></div>; }

function Dashboard() {
  const [view, setView] = useState<View>("Overview");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [category, setCategory] = useState<Category | "">("");
  const [editing, setEditing] = useState<Expense | null>(null);
  const [entry, setEntry] = useState(false);
  const [initial, setInitial] = useState<ReceiptSuggestion | undefined>();
  const [balance, setBalance] = useState(false);
  const [notice, setNotice] = useState("");
  const settings = useQuery(api.finance.getSettings);
  const data = useQuery(api.finance.dashboard, { month });
  const setConsent = useMutation(api.finance.saveSettings);
  const currency = settings?.currency ?? "ZAR";
  function openEntry(item?: Expense) { setEditing(item ?? null); setInitial(undefined); setEntry(true); }
  function closeEntry() { setEntry(false); setEditing(null); setInitial(undefined); }
  function scanned(suggestion: ReceiptSuggestion) { setInitial(suggestion); setEditing(null); setEntry(true); }
  return <div className="app-shell"><aside className="sidebar"><Brand /><p className="nav-caption">YOUR SPACE</p><nav>{nav.map((item) => <button key={item.label} className={view === item.label ? "nav-item active" : "nav-item"} onClick={() => { setView(item.label); setNotice(""); }}><span>{item.icon}</span>{item.label}{view === item.label && <b>↗</b>}</button>)}</nav><div className="sidebar-bottom"><div className="mini-card"><span>✳</span><strong>A little better,<br />every day.</strong><p>Small money moves add up.</p></div><div className="profile"><UserButton /><div><strong>Your account</strong><small>Personal workspace</small></div></div></div></aside><div className="workspace"><header className="topbar"><div><span className="breadcrumb">YOUR MONEY /</span> <strong>{view.toUpperCase()}</strong></div><div className="topbar-actions"><span className="live-dot" /> <span>ALL SYSTEMS GO</span><div className="mobile-profile"><UserButton /></div></div></header><main className="main"><div className="heading"><div><div className="eyebrow"><span /> A LITTLE CLARITY GOES A LONG WAY.</div><h1>{view === "Overview" ? <>Hello, <em>money human.</em></> : view === "Expenses" ? <>Every <em>little thing.</em></> : view === "Scan receipt" ? <>Scan it. <em>Sorted.</em></> : <>Hey, I’m <em>Tabby.</em></>}</h1><p>{view === "Overview" ? "Here’s what’s happening with your money." : view === "Expenses" ? "A clearer picture of where it all goes." : view === "Scan receipt" ? "Turn that crumpled receipt into something useful." : "Your friendly little budgeting sidekick."}</p></div><button className="button primary" onClick={() => view === "Scan receipt" ? document.getElementById("receipt-upload")?.click() : openEntry()}><span>＋</span> {view === "Scan receipt" ? "Choose receipt" : "Add expense"}</button></div>
  <div className="mobile-nav">{nav.map((item) => <button className={view === item.label ? "active" : ""} key={item.label} onClick={() => setView(item.label)}>{item.icon} {item.label}</button>)}</div>
  {notice && <p className="notice" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice("")}>×</button></p>}
  {view === "Overview" && <><div className="section-head"><h2>The big picture<span>.</span></h2><div className="month-control"><button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>‹</button><span>{new Date(`${month}-01T12:00:00`).toLocaleDateString("en-ZA", { month: "long", year: "numeric" })}</span><button aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>›</button></div></div><div className="stats"><article className="stat balance"><div><span>AVAILABLE BALANCE</span><b>↗</b></div><strong>{data?.available === null || data?.available === undefined ? "Not set" : formatAmount(data.available, currency)}</strong><p>{settings?.snapshotAt ? "After expenses added since your snapshot." : "Give yourself a starting point."}</p><button onClick={() => setBalance(true)}>{settings?.balance === undefined ? "Set your balance" : "Update balance"} <span>→</span></button></article><article className="stat"><div><span>SPENT THIS MONTH</span><b>↘</b></div><strong>{formatAmount(data?.total ?? 0, currency)}</strong><p>{data?.count ?? 0} expense{data?.count === 1 ? "" : "s"} recorded</p><span className="stat-foot">A little awareness goes a long way.</span></article><article className="stat purple"><div><span>TOP CATEGORY</span><b>✳</b></div><strong className="category-stat">{[...(data?.categories ?? [])].sort((a, b) => b.amount - a.amount)[0]?.category ?? "Not yet"}</strong><p>{data?.total ? `${Math.round(([...(data.categories)].sort((a, b) => b.amount - a.amount)[0]?.amount ?? 0) / data.total * 100)}% of this month’s spending` : "Your patterns will show up here."}</p><span className="stat-foot">Little things tell a bigger story.</span></article></div><div className="overview-grid"><section className="panel"><div className="panel-heading"><div><h2>Where it went<span>.</span></h2><p>Spending by category.</p></div><span className="chip">THIS MONTH</span></div>{data?.categories.length ? <div className="bars">{[...data.categories].sort((a, b) => b.amount - a.amount).map((item, index) => <div className="bar-row" key={item.category}><span><i style={{ background: ["#f5df58", "#b8a4e8", "#a8d3ba", "#f0a48a"][index % 4] }} />{item.category}</span><div><i style={{ width: `${item.amount / data.total * 100}%`, background: ["#f5df58", "#b8a4e8", "#a8d3ba", "#f0a48a"][index % 4] }} /></div><strong>{formatAmount(item.amount, currency)}</strong></div>)}</div> : <div className="empty-visual"><span>▥</span><strong>Nothing to chart just yet.</strong><p>Add an expense and your patterns will appear here.</p></div>}</section><section className="panel assistant-panel"><div className="panel-heading"><div><h2>Meet Tabby<span>.</span></h2><p>Your little budgeting sidekick.</p></div><span className="assistant-icon">✳</span></div><p>Good money habits start with noticing the little things. Tabby can help you see them.</p><button className="button dark" onClick={() => setView("Tabby AI")}>Get a little insight <span>↗</span></button><small>Always optional. No receipt images sent to AI.</small></section></div><section className="panel recent"><div className="panel-heading"><div><h2>Recent activity<span>.</span></h2><p>The little things add up.</p></div><button className="text-button" onClick={() => setView("Expenses")}>View all <span>↗</span></button></div><ExpenseRows items={data?.recent ?? []} currency={currency} onEdit={openEntry} /></section></>}
  {view === "Expenses" && <><div className="section-head"><h2>Your expenses<span>.</span></h2><div className="filters"><input type="month" aria-label="Filter by month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} /><select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value as Category | "")}><option value="">All categories</option>{categories.map((value) => <option key={value}>{value}</option>)}</select></div></div><section className="panel"><Expenses month={month} category={category || undefined} currency={currency} onEdit={openEntry} /></section></>}
  {view === "Scan receipt" && <Scanner onScanned={scanned} onManual={() => openEntry()} />}
  {view === "Tabby AI" && <Assistant month={month} consent={settings?.aiConsent ?? false} currency={currency} totals={data} onConsent={async (consent) => { await saveConsent(consent); }} />}
  <footer className="footer"><span>GOOD THINGS GROW FROM LITTLE HABITS.</span><span>MADE FOR THE EVERYDAY. <b>✳</b></span></footer></main></div>
  {entry && <ExpenseForm expense={editing} initial={initial} currency={currency} close={closeEntry} done={(message) => { setNotice(message); closeEntry(); }} />}
  {balance && <BalanceForm balance={settings?.balance} currency={currency} close={() => setBalance(false)} done={() => { setBalance(false); setNotice("Balance updated."); }} />}
  </div>;
  async function saveConsent(consent: boolean) { await setConsent({ aiConsent: consent }); }
}

function Expenses({ month, category, currency, onEdit }: { month: string; category?: Category; currency: string; onEdit: (item: Expense) => void }) {
  const { results, status, loadMore } = usePaginatedQuery(api.finance.listExpenses, { month, category }, { initialNumItems: 20 });
  return <><ExpenseRows items={results} currency={currency} onEdit={onEdit} />{status === "LoadingFirstPage" && <p className="empty">Loading expenses…</p>}{status === "CanLoadMore" && <button className="button secondary" onClick={() => loadMore(20)}>Load more</button>}</>;
}

function ExpenseRows({ items, currency, onEdit }: { items: Expense[]; currency: string; onEdit: (item: Expense) => void }) {
  return items.length ? <div className="expense-list"><div className="table-head"><span>MERCHANT / CATEGORY</span><span>DATE</span><span>AMOUNT</span><span /></div>{items.map((item) => <button className="expense-row" key={item._id} onClick={() => onEdit(item)}><span><i>{item.category === "Groceries" ? "◈" : item.category === "Food & drink" ? "☕" : item.category === "Transport" ? "↗" : "✳"}</i><span><strong>{item.merchant}</strong><small>{item.category}</small></span></span><span>{new Date(`${item.date}T12:00:00`).toLocaleDateString("en-ZA", { day: "numeric", month: "short" })}</span><strong>{formatAmount(item.amount, currency)}</strong><span>↗</span></button>)}</div> : <div className="empty"><span>✳</span><strong>No expenses yet.</strong><p>When you add one, it’ll feel right at home here.</p></div>;
}

function ExpenseForm({ expense, initial, currency, close, done }: { expense: Expense | null; initial?: ReceiptSuggestion; currency: string; close: () => void; done: (message: string) => void }) {
  const [merchant, setMerchant] = useState(expense?.merchant ?? initial?.merchant ?? "");
  const [amount, setAmount] = useState(expense ? moneyInput(expense.amount) : initial?.amount ?? "");
  const [category, setCategory] = useState<Category>(expense?.category ?? initial?.category ?? "Other");
  const [date, setDate] = useState(expense?.date ?? initial?.date ?? today());
  const [note, setNote] = useState(expense?.note ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [saveImage, setSaveImage] = useState(true);
  const save = useMutation(api.finance.saveExpense);
  const remove = useMutation(api.finance.deleteExpense);
  const upload = useMutation(api.finance.uploadReceipt);
  const claim = useMutation(api.finance.claimReceipt);
  const receipt = useQuery(api.finance.receiptUrl, expense?._id ? { id: expense._id } : "skip");
  return <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-label={expense ? "Edit expense" : "Add expense"}><button className="close" aria-label="Close" onClick={close}>×</button><div className="eyebrow"><span /> LITTLE THINGS ADD UP.</div><h2>{expense ? "Edit expense" : "Add an expense"}<span>.</span></h2><p>Make it yours. You can always edit it later.</p><form onSubmit={async (event) => { event.preventDefault(); const value = parseAmount(amount); if (value === null || value <= 0) { setError("Enter an amount greater than zero."); return; } setPending(true); setError(""); try { let receipt = expense?.receipt; if (initial?.file && saveImage) { const url = await upload({}); const response = await fetch(url, { method: "POST", headers: { "Content-Type": initial.file.type }, body: initial.file }); if (!response.ok) throw new Error("Could not upload the receipt image."); const result = await response.json() as { storageId: Id<"_storage"> }; await claim({ id: result.storageId }); receipt = result.storageId; } await save({ id: expense?._id, merchant: merchant.trim(), amount: value, category, date, note: note || undefined, receipt }); done(expense ? "Expense updated." : "Expense added."); } catch (error) { setError(error instanceof Error ? error.message : "Could not save the expense."); } finally { setPending(false); } }}><label>Merchant<input autoFocus value={merchant} maxLength={100} onChange={(event) => { setMerchant(event.target.value); if (!expense && !initial) setCategory(suggestCategory(event.target.value)); }} required placeholder="e.g. The corner coffee shop" /></label><div className="form-grid"><label>Amount ({currency})<input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required placeholder="0.00" /></label><label>Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label></div><label>Category<select value={category} onChange={(event) => setCategory(event.target.value as Category)}>{categories.map((value) => <option key={value}>{value}</option>)}</select></label><label>Note <small>(optional)</small><input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} placeholder="Anything you’d like to remember" /></label>{initial?.file && <label className="consent"><input type="checkbox" checked={saveImage} onChange={(event) => setSaveImage(event.target.checked)} /><span>Save the receipt image privately with this expense.</span></label>}{receipt && <a href={receipt} target="_blank" rel="noreferrer">View saved receipt ↗</a>}{error && <p className="error" role="alert">{error}</p>}<div className="modal-actions"><button className="button primary" disabled={pending}>{pending ? "Saving…" : "Save expense"} <span>↗</span></button>{expense && <button type="button" className="text-button danger" disabled={pending} onClick={async () => { if (!window.confirm("Delete this expense? This cannot be undone.")) return; setPending(true); try { await remove({ id: expense._id }); done("Expense deleted."); } catch (error) { setError(error instanceof Error ? error.message : "Could not delete the expense."); } finally { setPending(false); } }}>Delete</button>}</div></form></section></div>;
}

function BalanceForm({ balance, currency, close, done }: { balance?: number; currency: string; close: () => void; done: () => void }) {
  const [amount, setAmount] = useState(balance === undefined ? "" : moneyInput(balance));
  const [chosenCurrency, setChosenCurrency] = useState(currency);
  const [error, setError] = useState("");
  const save = useMutation(api.finance.saveSettings);
  return <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-label="Set balance"><button className="close" aria-label="Close" onClick={close}>×</button><h2>Your starting point<span>.</span></h2><p>Enter what you have now. Expenses added after this snapshot are subtracted; older records stay in history.</p><form onSubmit={async (event) => { event.preventDefault(); const negative = amount.trim().startsWith("-"); const value = parseAmount(negative ? amount.trim().slice(1) : amount); if (value === null) { setError("Enter a valid balance."); return; } try { await save({ balance: negative ? -value : value, currency: chosenCurrency }); done(); } catch (error) { setError(error instanceof Error ? error.message : "Could not save balance."); } }}><label>Currency<select value={chosenCurrency} onChange={(event) => setChosenCurrency(event.target.value)}><option value="ZAR">ZAR — South African rand</option><option value="USD">USD — US dollar</option><option value="EUR">EUR — euro</option><option value="GBP">GBP — British pound</option></select></label><label>Current balance ({chosenCurrency})<input autoFocus inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required /></label>{error && <p className="error" role="alert">{error}</p>}<button className="button primary">Save balance <span>↗</span></button></form></section></div>;
}

function Scanner({ onScanned, onManual }: { onScanned: (value: ReceiptSuggestion) => void; onManual: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [raw, setRaw] = useState("");
  const [pending, setPending] = useState(false);
  const cancel = useRef(false);
  async function scan() {
    if (!file) return;
    setPending(true); setError(""); setRaw(""); cancel.current = false;
    const { createWorker } = await import("tesseract.js");
    let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
    try {
      worker = await createWorker("eng", 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr/core", langPath: "/ocr/lang", logger: (message) => { if (message.status === "recognizing text") setProgress(`Reading receipt… ${Math.round((message.progress ?? 0) * 100)}%`); else setProgress("Getting the scanner ready…"); } });
      if (cancel.current) return;
      const result = await worker.recognize(file);
      if (cancel.current) return;
      setRaw(result.data.text);
      if (!result.data.text.trim()) { setError("No readable text was found. Try a brighter, clearer photo or enter it manually."); return; }
      onScanned({ ...parseReceipt(result.data.text), file });
    } catch { if (!cancel.current) setError("The scanner could not read this receipt. Try again or enter it manually."); } finally { await worker?.terminate(); setPending(false); }
  }
  return <section className="panel scanner"><div className="panel-heading"><div><h2>Give it a little scan<span>.</span></h2><p>Private, on-device recognition. No AI key required.</p></div><span className="assistant-icon">⌁</span></div><div className="scan-grid"><label className="upload-area"><input id="receipt-upload" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => { const selected = event.target.files?.[0]; if (!selected) return; if (!["image/jpeg", "image/png", "image/webp"].includes(selected.type) || selected.size > 10 * 1024 * 1024) { setError("Choose a JPG, PNG or WebP under 10 MB."); return; } if (preview) URL.revokeObjectURL(preview); setFile(selected); setPreview(URL.createObjectURL(selected)); setError(""); setRaw(""); }} /><span>⌁</span><strong>Drop your receipt here.</strong><p>Or tap to choose a photo. JPG, PNG or WebP, up to 10 MB.</p><small>We never send the image to an AI provider.</small></label><div className="scan-info">{preview ? <Image src={preview} alt="Receipt to scan" width={220} height={160} unoptimized /> : <div className="receipt-illustration">✳<i /><i /><i /><i /><i /></div>}<h3>{preview ? "Looking good?" : "A little tip."}</h3><p>{preview ? "Make sure the merchant and total are clear, then give it a scan." : "Use a flat, well-lit photo. We’ll suggest fields; you always review them before saving."}</p></div></div>{error && <p className="error" role="alert">{error}</p>}{pending && <p role="status">{progress}</p>}{raw && <details><summary>Recognized text</summary><pre>{raw}</pre></details>}<div className="scan-actions"><button className="button primary" disabled={!file || pending} onClick={scan}>{pending ? "Scanning…" : "Scan receipt"} <span>↗</span></button><button className="button secondary" onClick={onManual}>Enter manually</button></div></section>;
}

function Assistant({ month, consent, currency, totals, onConsent }: { month: string; consent: boolean; currency: string; totals?: { total: number; categories: { category: string; amount: number }[]; available: number | null }; onConsent: (consent: boolean) => Promise<void> }) {
  const [result, setResult] = useState<{ source: "ai" | "rules"; message: string | null; insights: string[] } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const getAdvice = useAction(api.assistant.getAdvice);
  const fallback = localInsights(totals?.total ?? 0, totals?.categories ?? [], totals?.available ?? null, currency);
  return <section className="panel assistant-page"><div className="panel-heading"><div><h2>A little perspective<span>.</span></h2><p>Clear, grounded suggestions for your money.</p></div><span className="assistant-icon">✳</span></div><div className="assistant-intro"><strong>Hey! I’m Tabby.</strong><p>I can help you notice patterns and suggest small, practical steps. I never see your receipt images, merchant names or notes.</p></div><label className="consent"><input type="checkbox" checked={consent} onChange={async (event) => { try { await onConsent(event.target.checked); setResult(null); } catch { setError("Could not update your AI preference."); } }} /><span>Allow Tabby AI to send anonymized spending totals and categories to OpenRouter. This is optional; free quotas may apply.</span></label><div className="insights"><h3>{result?.source === "ai" ? "TABBY AI" : "RULE-BASED INSIGHTS"}</h3>{result?.message && <p>{result.message}</p>}{(result?.insights ?? fallback).map((text) => <p key={text}>✳ <span>{text}</span></p>)}</div>{error && <p className="error" role="alert">{error}</p>}<button className="button primary" disabled={pending} onClick={async () => { setPending(true); setError(""); try { setResult(await getAdvice({ month })); } catch { setError("Could not get insights right now. The rule-based insights above are still available."); } finally { setPending(false); } }}>{pending ? "Thinking…" : "Get my insights"} <span>↗</span></button><small>General budgeting information only; not financial advice. Insights use the selected month only.</small></section>;
}
