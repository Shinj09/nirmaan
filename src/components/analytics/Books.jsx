import { ListSkeleton } from "../ui/Skeleton.jsx";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Lock, Plus, Printer } from "lucide-react";
import { Card, Field, fieldClass } from "../ui/Card.jsx";
import { formatRs } from "../../lib/fees.js";
import { formatBoth } from "../../lib/bsDate.js";
import { PAGE, addDays, booksCall, downloadCsv, journal, nepalToday, statements } from "../../lib/books.js";
import AddEntry, { primary, quiet } from "./AddEntry.jsx";

const money = (/** @type {number | string} */ n) => (Number(n) ? formatRs(n) : "");
const NOTE = "Records for you and your accountant. Not a tax invoice, and not checked by an auditor.";

function Journal({ business, from, to, version, onChanged }) {
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const load = useCallback(async (offset = 0) => {
    const r = await journal(business.id, from, to, offset);
    setError(r.error);
    setMore(r.rows.length === PAGE);
    setRows((old) => (offset && old ? [...old, ...r.rows] : r.rows));
  }, [business.id, from, to]);
  useEffect(() => { load(); }, [load, version]);

  async function takeBack(entry) {
    const reason = window.prompt(`Why is no. ${entry.entry_no} wrong? It stays in the journal, and a second entry takes it back.`);
    if (reason === null) return;
    const r = await booksCall("reverse_book_entry", { p_entry: entry.id, p_reason: reason }, "Not done. Please try again.");
    if (r.error) return setError(r.error);
    onChanged(`Entry no. ${entry.entry_no} is taken back by no. ${r.data}.`);
  }
  async function download() {
    setBusy(true);
    const out = /** @type {(string | number)[][]} */ ([["No.", "Date", "Note", "Code", "Account", "Debit", "Credit", "Written by"]]);
    for (let offset = 0; ; offset += 500) {
      const r = await journal(business.id, from, to, offset, 500);
      if (r.error) { setBusy(false); return setError(r.error); }
      for (const e of r.rows) for (const l of e.book_lines) out.push([e.entry_no, e.entry_date, e.memo, l.book_accounts.code, l.book_accounts.name, Number(l.debit), Number(l.credit), e.created_by_name]);
      if (r.rows.length < 500) break;
    }
    setBusy(false);
    downloadCsv(`journal-${from}-${to}`, out);
  }

  if (error && !rows?.length) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!rows) return <ListSkeleton />;
  const undone = new Set(rows.map((r) => r.reverses).filter(Boolean));
  return (
    <Card as="section" className="!p-4 sm:!p-6">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Journal</h2>{rows.length > 0 && <button type="button" className={quiet} disabled={busy} onClick={download}><Download className="h-4 w-4" aria-hidden="true" /> {busy ? "Preparing..." : "Excel"}</button>}</div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      {rows.length === 0 && <p className="mt-2 text-sm text-slate-600">Nothing in this period.</p>}
      <ul className="divide-y divide-sage-200">
        {rows.map((e) => (
          <li key={e.id} className="py-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="break-words font-medium">{e.entry_no}. {e.memo}{undone.has(e.id) && <span className="font-normal text-slate-500"> (taken back)</span>}</p><p className="text-xs text-slate-500">{formatBoth(e.entry_date)}{e.created_by_name && " · " + e.created_by_name}</p></div>
              {e.source === "manual" && !undone.has(e.id) && <button type="button" onClick={() => takeBack(e)} className="min-h-11 shrink-0 px-2 text-xs font-medium text-red-700 hover:underline">Take back</button>}
            </div>
            <table className="mt-2 w-full tabular-nums">
              <thead className="sr-only"><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead>
              <tbody>{e.book_lines.map((l) => <tr key={l.position}><td className={"py-0.5 pr-2 " + (Number(l.credit) ? "pl-5" : "")}>{l.book_accounts.name}</td><td className="w-24 whitespace-nowrap text-right sm:w-32">{money(l.debit)}</td><td className="w-24 whitespace-nowrap text-right sm:w-32">{money(l.credit)}</td></tr>)}</tbody>
            </table>
          </li>
        ))}
      </ul>
      {more && <button type="button" className={quiet} onClick={() => load(rows.length)}>Show more</button>}
    </Card>
  );
}

function Ledger({ business, accounts, from, to, version }) {
  const [account, setAccount] = useState(accounts.find((a) => a.key === "cash")?.id ?? "");
  const [data, setData] = useState(/** @type {any} */ (null));
  const [error, setError] = useState("");
  useEffect(() => {
    if (!account) return;
    let open = true;
    booksCall("book_ledger", { p_business: business.id, p_account: account, p_from: from, p_to: to }).then((r) => {
      if (open) { setError(r.error); setData(r.data); }
    });
    return () => { open = false; };
  }, [business.id, account, from, to, version]);
  const a = accounts.find((x) => x.id === account);
  // Income, debts and the owner's money grow on the credit side, so they are shown as plus there.
  const sign = a && ["liability", "equity", "income"].includes(a.kind) ? -1 : 1;
  let balance = Number(data?.opening ?? 0);
  const rows = (data?.lines ?? []).map((l) => ({ ...l, balance: (balance = Math.round((balance + Number(l.debit) - Number(l.credit)) * 100) / 100) }));
  return (
    <Card as="section" className="!p-4 sm:!p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Account" className="min-w-0 flex-1">{(p) => <select {...p} className={fieldClass + " max-w-sm"} value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((x) => <option key={x.id} value={x.id}>{x.code} {x.name}</option>)}</select>}</Field>
        {rows.length > 0 && <button type="button" className={quiet} onClick={() => downloadCsv(`ledger-${a.code}-${from}-${to}`, [["Date", "No.", "Note", "Debit", "Credit", "Balance"], [from, "", "Balance before", "", "", sign * Number(data.opening)], ...rows.map((l) => [l.day, l.entry_no, l.memo, Number(l.debit), Number(l.credit), sign * l.balance])])}><Download className="h-4 w-4" aria-hidden="true" /> Excel</button>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      {data && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
            <thead><tr className="text-xs text-slate-500"><th className="py-2 pr-3 font-medium">Date</th><th className="pr-3 font-medium">Entry</th><th className="px-3 text-right font-medium">Debit</th><th className="px-3 text-right font-medium">Credit</th><th className="pl-3 text-right font-medium">Balance</th></tr></thead>
            <tbody>
              <tr className="border-t border-sage-200"><td className="py-2 pr-3" colSpan={4}>Balance before</td><td className="whitespace-nowrap pl-3 text-right">{formatRs(sign * Number(data.opening) || 0)}</td></tr>
              {rows.map((l) => <tr key={l.entry_no + "-" + l.position} className="border-t border-sage-200"><td className="whitespace-nowrap py-2 pr-3">{l.day}</td><td className="pr-3">{l.entry_no}. {l.memo}</td><td className="whitespace-nowrap px-3 text-right">{money(l.debit)}</td><td className="whitespace-nowrap px-3 text-right">{money(l.credit)}</td><td className="whitespace-nowrap pl-3 text-right font-medium">{formatRs(sign * l.balance || 0)}</td></tr>)}
            </tbody>
          </table>
          {rows.length === 5000 && <p className="mt-2 text-xs text-slate-600">Only the first 5,000 lines are shown. Choose a shorter period.</p>}
        </div>
      )}
    </Card>
  );
}

function Rows({ title, rows, totalName, total }) {
  return (
    <table className="w-full text-sm tabular-nums"><caption className="py-2 text-left font-semibold">{title}</caption>
      <tbody>{rows.map((r) => <tr key={r.name} className="border-t border-slate-200"><td className="py-1.5 pr-3">{r.name}</td><td className="whitespace-nowrap text-right">{formatRs(r.amount)}</td></tr>)}
        <tr className="border-t-2 border-slate-300 font-semibold"><td className="py-1.5 pr-3">{totalName}</td><td className="whitespace-nowrap text-right">{formatRs(total)}</td></tr></tbody></table>
  );
}

function Statements({ business, report, from, to }) {
  const s = statements(report.accounts);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={quiet} onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden="true" /> Print or save as PDF</button>
        <button type="button" className={quiet} onClick={() => downloadCsv(`trial-balance-${to}`, [["Code", "Account", "Debit", "Credit"], ...s.trial.map((t) => [t.code, t.name, t.debit, t.credit])])}><Download className="h-4 w-4" aria-hidden="true" /> Trial balance for Excel</button>
      </div>
      <div className="light-zone print-area space-y-6 rounded-2xl bg-white p-5 text-slate-900 shadow-sm sm:p-8">
        <header><h2 className="text-lg font-bold">{business.name}</h2><p className="text-sm text-slate-600">{formatBoth(from)} to {formatBoth(to)}</p></header>
        <section><h3 className="border-b border-slate-300 pb-1 font-bold">Profit and loss</h3>
          <Rows title="Income" rows={s.income} totalName="Total income" total={s.totalIncome} />
          <Rows title="Expenses" rows={s.expenses} totalName="Total expenses" total={s.totalExpenses} />
          <p className="mt-2 flex justify-between rounded-lg bg-slate-100 px-3 py-2 font-bold"><span>{s.profit < 0 ? "Loss" : "Profit"}</span><span>{formatRs(Math.abs(s.profit))}</span></p></section>
        <section><h3 className="border-b border-slate-300 pb-1 font-bold">Balance sheet on {formatBoth(to)}</h3>
          <Rows title="What the business has" rows={s.assets} totalName="Total" total={s.totalAssets} />
          <Rows title="What it owes, and the owner's part" rows={[...s.liabilities, ...s.equity]} totalName="Total" total={s.totalOwed} /></section>
        <section><h3 className="border-b border-slate-300 pb-1 font-bold">Trial balance on {formatBoth(to)}</h3>
          <table className="w-full text-sm tabular-nums"><thead><tr className="text-xs text-slate-600"><th className="py-2 pr-2 text-left font-medium">Account</th><th className="text-right font-medium">Debit</th><th className="pl-2 text-right font-medium">Credit</th></tr></thead>
            <tbody>{s.trial.map((t) => <tr key={t.code} className="border-t border-slate-200"><td className="py-1.5 pr-2">{t.code} {t.name}</td><td className="whitespace-nowrap text-right">{money(t.debit)}</td><td className="whitespace-nowrap pl-2 text-right">{money(t.credit)}</td></tr>)}
              <tr className="border-t-2 border-slate-300 font-semibold"><td className="py-1.5">Total</td>{["debit", "credit"].map((k) => <td key={k} className="whitespace-nowrap pl-2 text-right">{formatRs(Math.round(s.trial.reduce((n, t) => n + t[k] * 100, 0)) / 100)}</td>)}</tr></tbody></table></section>
        <p className="text-xs text-slate-600">{NOTE} Money counts on the day it came in or went out.</p>
      </div>
    </div>
  );
}

function Checks({ business, role, report, onChanged }) {
  const c = report.checks;
  const yesterday = addDays(nepalToday(), -1);
  const [day, setDay] = useState(yesterday);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const list = [
    [c.unbalanced === 0, "Every entry has the same amount on both sides", `${c.unbalanced} entries do not`],
    [c.missing === 0, "No entry number is missing", `${c.missing} numbers are missing`],
    [!report.cash_low, "Cash never goes below zero", report.cash_low && `On ${formatBoth(report.cash_low.day)} the books show ${formatRs(report.cash_low.amount)} in cash. Usually the starting cash or a sale is not written down.`],
    [c.late === 0, "Entries by hand were written within a week", `${c.late} were written more than a week later`],
    [c.taken_back === 0, "No entry was taken back in this period", `${c.taken_back} were. Each one says why.`],
    [c.cancelled_sales === 0, "No walk-in sale was cancelled in this period", `${c.cancelled_sales} were`],
  ];
  async function close() {
    if (!window.confirm(`Close the books up to ${formatBoth(day)}? After this nothing on those days can be added or changed. This cannot be undone.`)) return;
    setBusy(true);
    const r = await booksCall("close_books", { p_business: business.id, p_to: day }, "Not closed. Please try again.");
    setBusy(false);
    setError(r.error);
    if (!r.error) onChanged(`The books are closed up to ${formatBoth(day)}.`);
  }
  return (
    <div className="space-y-5">
      <Card as="section">
        <h2 className="font-semibold">Ready for your accountant?</h2>
        <p className="mt-1 text-sm text-slate-600">What an accountant looks at first. The app can check the records, but only a licensed auditor can audit your business.</p>
        <ul className="mt-4 space-y-3 text-sm">{list.map(([ok, good, bad]) => (
          <li key={String(good)} className="flex gap-2.5">{ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green-700" aria-label="Good" /> : <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" aria-label="Look at this" />}<span>{good}{!ok && <span className="block text-slate-600">{bad}</span>}</span></li>))}</ul>
        <p className="mt-4 text-xs text-slate-600">{c.entries} entries in total, {c.by_hand} written by hand in this period.</p>
      </Card>
      <Card as="section">
        <h2 className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" aria-hidden="true" /> Close a period</h2>
        <p className="mt-1 text-sm text-slate-600">{report.closed_to ? `Closed up to ${formatBoth(report.closed_to)}.` : "Nothing is closed yet."} Close a month or year after your accountant has checked it. Later corrections are then written on the day you make them.</p>
        {role === "owner" ? (
          <div className="mt-3 flex flex-wrap items-end gap-3"><Field label="Up to and including">{(p) => <input {...p} type="date" max={yesterday} className={fieldClass} value={day} onChange={(e) => setDay(e.target.value)} />}</Field><button type="button" className={quiet} disabled={busy || !day} onClick={close}>{busy ? "Closing..." : "Close"}</button></div>
        ) : <p className="mt-2 text-sm text-slate-600">Only the owner can do this.</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </Card>
    </div>
  );
}

/** The four bookkeeping views. Opening them first brings the books up to date with orders, bookings, fees and sales. */
export default function Books({ business, role, view, from, to }) {
  const [report, setReport] = useState(/** @type {any} */ (null));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);

  const load = useCallback(async (sync = true) => {
    if (sync) {
      for (let wrote = 3000; wrote >= 3000; ) {
        const s = await booksCall("books_sync", { p_business: business.id });
        if (s.error) return setError(s.error);
        wrote = Number(s.data);
      }
    }
    const r = await booksCall("book_report", { p_business: business.id, p_from: from, p_to: to });
    setError(r.error);
    if (!r.error) { setReport(r.data); setVersion((v) => v + 1); }
  }, [business.id, from, to]);
  useEffect(() => { load(); }, [load]);
  const changed = (/** @type {string} */ text) => { setMessage(text); setAdding(false); load(); };

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!report) return <p className="text-sm text-slate-600">Bringing the books up to date...</p>;
  return (
    <div className="space-y-4">
      {!adding && <button type="button" className={primary} onClick={() => { setMessage(""); setAdding(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Add an expense or other entry</button>}
      {message && <p role="status" className="text-sm text-forest-800">{message}</p>}
      {adding && <AddEntry business={business} accounts={report.accounts} onAccounts={() => load(false)} onSaved={(no) => changed(`Saved as entry no. ${no}.`)} onClose={() => setAdding(false)} />}
      {view === "journal" && <Journal business={business} from={from} to={to} version={version} onChanged={changed} />}
      {view === "ledger" && <Ledger business={business} accounts={report.accounts} from={from} to={to} version={version} />}
      {view === "reports" && <Statements business={business} report={report} from={from} to={to} />}
      {view === "checks" && <Checks business={business} role={role} report={report} onChanged={changed} />}
    </div>
  );
}
