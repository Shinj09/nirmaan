import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Field, fieldClass } from "../ui/Card.jsx";
import { formatRs, parseAmount, sumAmounts } from "../../lib/fees.js";
import { formatBS } from "../../lib/bsDate.js";
import { MONEY_FORMS, booksCall, moneyLines, nepalToday } from "../../lib/books.js";

export const primary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-forest-900 px-5 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50";
export const quiet = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-sage-300 hover:bg-sage-100 disabled:opacity-50";
const KINDS = [["expense", "Expense"], ["income", "Income"], ["asset", "Something you own"], ["liability", "Something you owe"], ["equity", "Owner's money"]];
const blank = () => ({ key: crypto.randomUUID(), account: "", debit: "", credit: "" });

/** Money that did not come from an order, booking, fee or sale: in plain words, or as a full journal entry for an accountant. */
export default function AddEntry({ business, accounts, onSaved, onAccounts, onClose }) {
  const today = nepalToday();
  const id = useRef(crypto.randomUUID()); // the same for a retry, so an entry is never saved twice
  const [form, setForm] = useState("expense");
  const [day, setDay] = useState(today);
  const [memo, setMemo] = useState("");
  const [amount, setAmount] = useState("");
  const [money, setMoney] = useState("cash");
  const [picked, setPicked] = useState("");
  const [lines, setLines] = useState([blank(), blank()]);
  const [adding, setAdding] = useState(/** @type {{ name: string, kind: string } | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const full = form === "full";
  const kind = MONEY_FORMS.find((f) => f.id === form);
  const usesMoney = kind && (kind.debit === "money" || kind.credit === "money");
  const options = kind?.pick ? accounts.filter((a) => a.kind === kind.pick) : [];
  const sides = ["debit", "credit"].map((s) => sumAmounts(lines.map((l) => parseAmount(l[s]) ?? 0)));
  const change = (/** @type {string} */ key, /** @type {object} */ part) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...part } : l)));

  async function save(e) {
    e.preventDefault();
    const value = parseAmount(amount, { allowZero: false });
    let send;
    if (full) {
      const filled = lines.filter((l) => l.account || l.debit || l.credit);
      if (filled.length < 2 || filled.some((l) => !l.account || (parseAmount(l.debit || "0") === null) || (parseAmount(l.credit || "0") === null))) return setError("Every line needs an account and an amount.");
      if (sides[0] !== sides[1]) return setError("Both sides must be the same amount.");
      send = filled.map((l) => ({ account: l.account, debit: String(parseAmount(l.debit || "0")), credit: String(parseAmount(l.credit || "0")) }));
    } else {
      if (value === null) return setError("Enter an amount, like 3500 or 3,500.50.");
      if (kind.pick && !picked) return setError("Choose what it was for.");
      send = moneyLines(kind, value, kind.later || money !== "payable" ? money : "cash", picked);
    }
    setBusy(true);
    setError("");
    const r = await booksCall("add_book_entry", { p_business: business.id, p_id: id.current, p_day: day, p_memo: memo, p_lines: send }, "Not saved. Please try again.");
    setBusy(false);
    if (r.error) return setError(r.error);
    onSaved(r.data);
  }

  async function addAccount() {
    setBusy(true);
    const r = await booksCall("add_book_account", { p_business: business.id, p_name: adding.name, p_kind: adding.kind }, "Not added. Please try again.");
    setBusy(false);
    if (r.error) return setError(r.error);
    setError("");
    setAdding(null);
    await onAccounts();
    if (kind?.pick === adding.kind) setPicked(r.data);
  }

  return (
    <form onSubmit={save} className="glass space-y-4 rounded-2xl p-5">
      <div className="flex items-center justify-between"><h2 className="font-semibold">Add to the books</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100"><X className="h-4 w-4" /></button></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What happened">{(p) => (
          <select {...p} className={fieldClass} value={form} onChange={(e) => { setForm(e.target.value); setPicked(""); setMoney("cash"); setError(""); }}>
            {MONEY_FORMS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            <option value="full">Full journal entry (for accountants)</option>
          </select>)}</Field>
        <Field label="Date" hint={formatBS(day)}>{(p) => <input {...p} type="date" max={today} required className={fieldClass} value={day} onChange={(e) => setDay(e.target.value)} />}</Field>
        {!full && <Field label="Amount (Rs.)">{(p) => <input {...p} inputMode="decimal" autoComplete="off" required className={fieldClass} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>}
        {kind?.pick && <Field label="What it was for">{(p) => <select {...p} className={fieldClass} value={picked} onChange={(e) => setPicked(e.target.value)}><option value="">Choose...</option>{options.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}</Field>}
        {usesMoney && <Field label={kind.debit === "money" ? "Where it went" : "Paid from"}>{(p) => (
          <select {...p} className={fieldClass} value={money} onChange={(e) => setMoney(e.target.value)}><option value="cash">Cash in hand</option><option value="bank">Bank or wallet</option>{kind.later && <option value="payable">Not paid yet (you owe it)</option>}</select>)}</Field>}
        <Field label="Note" hint="For example: shop rent for Poush, bill no. 214">{(p) => <input {...p} required minLength={2} maxLength={200} className={fieldClass} value={memo} onChange={(e) => setMemo(e.target.value)} />}</Field>
      </div>
      {form === "customer" && <p className="text-sm text-slate-600">Is the person on the list &quot;Who owes you&quot; under Analytics? Then use the button there, so the list gets shorter too.</p>}
      {full && (
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={l.key} className="grid grid-cols-2 gap-2 border-b border-sage-200 pb-2 sm:grid-cols-[1fr_8rem_8rem]">
              <select aria-label={`Line ${i + 1} account`} className={fieldClass + " col-span-2 sm:col-span-1"} value={l.account} onChange={(e) => change(l.key, { account: e.target.value })}><option value="">Account...</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select>
              <input aria-label={`Line ${i + 1} debit`} placeholder="Debit" inputMode="decimal" className={fieldClass} value={l.debit} onChange={(e) => change(l.key, { debit: e.target.value, credit: "" })} />
              <input aria-label={`Line ${i + 1} credit`} placeholder="Credit" inputMode="decimal" className={fieldClass} value={l.credit} onChange={(e) => change(l.key, { credit: e.target.value, debit: "" })} />
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <button type="button" className={quiet} disabled={lines.length >= 20} onClick={() => setLines([...lines, blank()])}><Plus className="h-4 w-4" /> Line</button>
            <span className={sides[0] === sides[1] ? "text-slate-600" : "text-red-700"}>Debit {formatRs(sides[0])} · Credit {formatRs(sides[1])}</span>
          </div>
        </div>
      )}
      {adding ? (
        <div className="grid gap-2 rounded-xl border border-sage-200 p-3 sm:grid-cols-[1fr_12rem_auto]">
          <input aria-label="Name of the account" placeholder="For example: Packaging" maxLength={60} className={fieldClass} value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
          <select aria-label="Kind of account" className={fieldClass} value={adding.kind} onChange={(e) => setAdding({ ...adding, kind: e.target.value })}>{KINDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
          <button type="button" className={quiet} disabled={busy || !adding.name.trim()} onClick={addAccount}>Add</button>
        </div>
      ) : (full || kind?.pick) && <button type="button" className="min-h-11 text-sm font-medium text-forest-700 hover:underline" onClick={() => setAdding({ name: "", kind: kind?.pick ?? "expense" })}>Not in the list? Add an account</button>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={primary}>{busy ? "Saving..." : "Save"}</button>
    </form>
  );
}
