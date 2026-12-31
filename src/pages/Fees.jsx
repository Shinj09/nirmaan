import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { ArrowLeft, Pencil, Plus, Printer, Search, Trash2, Wallet, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { localDay } from "../lib/people.js";
import { classKey, classLabel } from "../lib/school.js";
import { useSchool } from "../lib/useSchool.js";
import { formatBS, formatBoth } from "../lib/bsDate.js";
import {
  FREQUENCIES, METHODS, balanceInfo, billTotal, classIdFor, feeError, feeTotals, formatRs, frequencyName, itemsForClass, methodName,
  parseAmount, periodFor, rupeesInWords,
} from "../lib/fees.js";
import { Badge, Field, fieldClass } from "../components/ui/Card.jsx";
import FeeStatement from "../components/fees/FeeStatement.jsx";

// /fees: the school's fee items (price list), bills for students, payments and printable receipts.
// Owners and admins only; the database (migration 0019) refuses everyone else. Nothing is paid online here:
// the office records money it has received. Mistakes are cancelled or voided, never deleted.

const TABS = [
  { id: "students", name: "Students" },
  { id: "bill", name: "Make bills" },
  { id: "items", name: "Fee items" },
];
const TONE = { due: "bad", advance: "good", clear: "neutral" };
const primary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60";
// The shared field look without its full width, for boxes that sit side by side in a row.
const inlineField = fieldClass.replace("w-full ", "");
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-sage-300 hover:bg-sage-100";

export default function Fees() {
  const { business, role, ready } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const allowed = Boolean(business && isAdmin && hasModule(business, "school.fees"));
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "students";
  const studentId = params.get("s");
  const school = useSchool(allowed ? business : null);
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!allowed) return;
    const [b, i] = await Promise.all([
      supabase.rpc("fee_balances", { p_business_id: business.id }),
      supabase.from("fee_items").select("id, class_id, name, amount, frequency, active").eq("business_id", business.id).order("name").limit(500),
    ]);
    const failed = b.error || i.error;
    setError(failed ? feeError(failed, "Could not load fees. Please reload the page.") : "");
    setRows(b.data ?? []);
    setItems(i.data ?? []);
  }, [allowed, business]);
  useEffect(() => {
    load();
  }, [load]);

  if (!ready) return <p className="p-6 text-sm text-slate-500">Loading...</p>;
  if (!allowed) {
    const text = !business || !hasModule(business, "school.fees") ? "Fees are for schools." : "Only the owner and admins can see fees.";
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">{text}</div></div>;
  }

  if (studentId) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 p-6 pb-28">
        <StudentFees key={studentId} business={business} personId={studentId} row={rows?.find((r) => r.person_id === studentId)}
          listLoaded={rows !== null} classes={school.classes} items={items} onBack={() => setParams({})} onChanged={load} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 pb-28">
      <header>
        <h1 className="text-2xl font-bold">Fees</h1>
        <p className="text-sm text-slate-600">
          Bills, payments and receipts. Only the owner and admins see this page. Record money here when the school receives it; nothing is paid online.
        </p>
      </header>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="text-sm text-forest-800">{message}</p>}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Fees">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { setMessage(""); setParams(t.id === "students" ? {} : { tab: t.id }); }}
            className={"min-h-11 rounded-full px-4 py-2 text-sm " + (tab === t.id ? "bg-forest-900 text-white" : "bg-white/70 text-slate-700 ring-1 ring-sage-200 hover:bg-white")}>
            {t.name}
          </button>
        ))}
      </div>

      {tab === "students" && <StudentList rows={rows} classes={school.classes} hasItems={items.length > 0} onOpen={(id) => setParams({ s: id })} onGo={(t) => setParams({ tab: t })} />}
      {tab === "bill" && <FeeReminders businessId={business.id} />}
      {tab === "bill" && <BulkBills business={business} school={school} items={items} onDone={() => load()} />}
      {tab === "items" && <FeeItems business={business} classes={school.classes} items={items} onChanged={load} />}
    </div>
  );
}

/** Off until the school switches it on: a reminder about a wrong bill would worry parents. */
function FeeReminders({ businessId }) {
  const [on, setOn] = useState(/** @type {boolean | null} */ (null));
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    supabase.from("fee_settings").select("reminders_on").eq("business_id", businessId).maybeSingle().then(({ data, error: e }) => {
      if (!live) return;
      setExists(Boolean(data));
      if (!e) setOn(Boolean(data?.reminders_on));
    });
    return () => {
      live = false;
    };
  }, [businessId]);
  if (on === null) return null;

  async function toggle() {
    if (!on && !window.confirm("Are your bills and payments up to date? Parents with unpaid bills will get reminders from this evening.")) return;
    setBusy(true);
    setError("");
    const table = supabase.from("fee_settings");
    const { data, error: e } = exists
      ? await table.update({ reminders_on: !on, updated_at: new Date().toISOString() }).eq("business_id", businessId).select("business_id")
      : await table.insert({ business_id: businessId, reminders_on: !on }).select("business_id");
    setBusy(false);
    if (e || !data?.length) return setError(feeError(e, "Not saved. Please try again."));
    setExists(true);
    setOn(!on);
  }

  return (
    <section className="glass space-y-2 rounded-2xl p-5">
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={on} disabled={busy} onChange={toggle} />
        <span>
          <span className="block font-semibold">Remind parents about fees</span>
          <span className="block text-sm text-slate-600">
            One phone alert up to 3 days before the due date, and one when a bill is 3 days late and still unpaid, between 6 and 9 pm.
            Only parents who turned on alerts on their family page get them, so keep telling the others yourself.
          </span>
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function StudentList({ rows, classes, hasItems, onOpen, onGo }) {
  const [query, setQuery] = useState("");
  const [klass, setKlass] = useState("");
  const [owingOnly, setOwingOnly] = useState(false);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((r) => (!q || r.full_name.toLowerCase().includes(q) || r.roll_no.toLowerCase() === q)
      && (!klass || classKey(r.class_name, r.section) === klass) && (!owingOnly || Number(r.balance) > 0));
  }, [rows, query, klass, owingOnly]);

  if (rows === null) return <p className="text-sm text-slate-500">Loading...</p>;
  const totals = feeTotals(rows);
  const billed = rows.reduce((s, r) => s + Number(r.billed), 0);
  const paid = rows.reduce((s, r) => s + Number(r.paid), 0);
  const started = rows.some((r) => Number(r.billed) !== 0 || Number(r.paid) !== 0);
  const visible = shown.slice(0, 300);

  return (
    <section className="space-y-4">
      {!started && (
        <div className="glass space-y-3 rounded-2xl p-5">
          <h2 className="font-semibold">Start with fees in three steps</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>Add your fee items, like tuition, computer or transport, with their amounts.</li>
            <li>Make the month's bills for a whole class in one go.</li>
            <li>Record each payment when a parent pays, and print a receipt.</li>
          </ol>
          <button type="button" className={primary} onClick={() => onGo(hasItems ? "bill" : "items")}>
            <Plus className="h-4 w-4" /> {hasItems ? "Make bills" : "Add fee items"}
          </button>
        </div>
      )}
      {started && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="glass rounded-2xl p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Still due</p>
            <p className="text-xl font-bold tabular-nums text-red-700">{formatRs(totals.due)}</p>
            <p className="text-xs text-slate-500">from {totals.owing} {totals.owing === 1 ? "student" : "students"}{totals.advance > 0 ? ` · ${formatRs(totals.advance)} paid ahead` : ""}</p>
          </div>
          <div className="glass rounded-2xl p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Received</p>
            <p className="text-xl font-bold tabular-nums">{formatRs(paid)}</p>
            <p className="text-xs text-slate-500">all recorded payments</p>
          </div>
          <div className="glass rounded-2xl p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Billed</p>
            <p className="text-xl font-bold tabular-nums">{formatRs(billed)}</p>
            <p className="text-xs text-slate-500">all bills that are not cancelled</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">Search students</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or roll number" className={fieldClass + " pl-9"} />
        </label>
        <select aria-label="Class" value={klass} onChange={(e) => setKlass(e.target.value)} className={inlineField}>
          <option value="">All classes</option>
          {classes.map((c) => <option key={c.id} value={classKey(c.name, c.section)}>{classLabel(c)}</option>)}
        </select>
        <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={owingOnly} onChange={(e) => setOwingOnly(e.target.checked)} /> Only students who owe
        </label>
      </div>

      {rows.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">
          No students yet. Add them on the <Link to="/people" className="underline">People</Link> page.
        </div>
      ) : shown.length === 0 ? (
        <p className="text-sm text-slate-500">No students match.</p>
      ) : (
        <ul className="glass divide-y divide-sage-200 rounded-2xl p-1">
          {visible.map((r) => {
            const info = balanceInfo(r.balance);
            const cls = r.class_name ? r.class_name + (r.section ? " " + r.section : "") : "";
            return (
              <li key={r.person_id}>
                <button type="button" onClick={() => onOpen(r.person_id)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-sage-100">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.full_name}</span>
                    <span className="block text-xs text-slate-500">
                      {[cls, r.roll_no && "Roll " + r.roll_no, !r.active && "Left the school"].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Badge tone={TONE[info.tone]}>{info.text}</Badge>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > visible.length && <p className="text-xs text-slate-500">Showing {visible.length} of {shown.length}. Search or pick a class to see the rest.</p>}
    </section>
  );
}

function StudentFees({ business, personId, row, listLoaded, classes, items, onBack, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState(/** @type {"payment" | "bill" | null} */ (null));
  const [receipt, setReceipt] = useState(null);

  const load = useCallback(async () => {
    const { data: d, error: e } = await supabase.rpc("child_fees", { p_person_id: personId });
    if (e) return setError(feeError(e, "Could not load this student's fees."));
    setError("");
    setData(d);
  }, [personId]);
  useEffect(() => {
    load();
  }, [load]);
  const refresh = () => {
    load();
    onChanged();
  };

  async function cancelBill(bill) {
    if (!window.confirm(`Cancel bill no. ${bill.bill_no} (${bill.period}, ${formatRs(bill.total)})? It stays in the records but no longer counts.`)) return;
    const { error: e } = await supabase.rpc("cancel_fee_bill", { p_bill_id: bill.id });
    if (e) return setError(feeError(e, "Not cancelled. Please try again."));
    setMessage(`Bill no. ${bill.bill_no} cancelled.`);
    refresh();
  }
  async function voidPayment(payment) {
    const reason = window.prompt(`Why is receipt no. ${payment.receipt_no} (${formatRs(payment.amount)}) wrong? It stays on the list, crossed out.`);
    if (reason === null) return;
    const { error: e } = await supabase.rpc("void_fee_payment", { p_payment_id: payment.id, p_reason: reason });
    if (e) return setError(feeError(e, "Not voided. Please try again."));
    setMessage(`Receipt no. ${payment.receipt_no} voided.`);
    refresh();
  }

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm hover:bg-sage-100">
      <ArrowLeft className="h-4 w-4" /> All students
    </button>
  );
  if (!row) {
    return (
      <>
        {back}
        <p className="glass rounded-2xl p-6 text-sm text-slate-600">
          {!listLoaded ? "Loading..." : error || "This student is not on the fees list. They may have been removed."}
        </p>
      </>
    );
  }
  const cls = row.class_name ? row.class_name + (row.section ? " " + row.section : "") : "";
  const classId = classIdFor(classes, row.class_name, row.section);
  const balance = data ? Number(data.balance) : Number(row.balance);
  const info = balanceInfo(balance);

  return (
    <>
      {back}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{row.full_name}</h1>
          <p className="text-sm text-slate-600">{[cls, row.roll_no && "Roll " + row.roll_no, !row.active && "Left the school"].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Balance</p>
          <p className={"text-2xl font-bold tabular-nums " + (info.tone === "due" ? "text-red-700" : info.tone === "advance" ? "text-green-700" : "")}>{info.text}</p>
        </div>
      </header>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => { setMessage(""); setForm("payment"); }}><Wallet className="h-4 w-4" /> Record payment</button>
        <button type="button" className={secondary} onClick={() => { setMessage(""); setForm("bill"); }}><Plus className="h-4 w-4" /> New bill</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="text-sm text-forest-800">{message}</p>}

      {form === "payment" && (
        <PaymentForm personId={personId} due={balance} onClose={() => setForm(null)}
          onSaved={(saved) => {
            setForm(null);
            setMessage(`Payment saved. Receipt no. ${saved?.receipt_no ?? ""}.`);
            refresh();
          }} />
      )}
      {form === "bill" && (
        <div className="glass space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">New bill for {row.full_name}</h2>
            <button type="button" aria-label="Close" onClick={() => setForm(null)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100"><X className="h-4 w-4" /></button>
          </div>
          <BillForm business={business} personIds={[personId]} classId={classId} items={items}
            onSaved={(r, period) => {
              if (r.created) {
                setForm(null);
                setMessage("Bill made.");
                refresh();
              } else setError(`No bill made: ${row.full_name} already has a bill for ${period}. Cancel that bill first, or use another period name.`);
            }} />
        </div>
      )}

      <section className="glass rounded-2xl p-5">
        <h2 className="mb-1 font-semibold">Statement</h2>
        {data === null ? <p className="text-sm text-slate-500">Loading...</p> : (
          <FeeStatement bills={data.bills} payments={data.payments} onCancelBill={cancelBill} onVoid={voidPayment} onReceipt={setReceipt} />
        )}
      </section>
      {receipt && <Receipt business={business} student={{ ...row, cls }} payment={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

function PaymentForm({ personId, due, onSaved, onClose }) {
  const today = localDay();
  const [amount, setAmount] = useState(due > 0 ? String(due) : "");
  const [method, setMethod] = useState("cash");
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    const value = parseAmount(amount, { allowZero: false });
    if (value === null) return setError("Enter the amount received, like 3500 or 3,500.50.");
    if (!paidOn || paidOn > today) return setError("The date cannot be in the future.");
    setBusy(true);
    const { data, error: err } = await supabase.rpc("record_fee_payment", {
      p_person_id: personId, p_amount: value, p_method: method, p_paid_on: paidOn, p_reference: reference.trim(), p_note: note.trim(),
    });
    setBusy(false);
    if (err) return setError(feeError(err, "Not saved. Please try again."));
    onSaved(data?.[0]);
  }

  return (
    <form onSubmit={save} className="glass space-y-3 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Record a payment</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount received (Rs.)" hint={parseAmount(amount) ? rupeesInWords(parseAmount(amount)) : undefined}>
          {(p) => <input {...p} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} className={fieldClass} required />}
        </Field>
        <Field label="Paid by">
          {(p) => <select {...p} value={method} onChange={(e) => setMethod(e.target.value)} className={fieldClass}>{METHODS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}
        </Field>
        <Field label="Date" hint={paidOn ? formatBS(paidOn) : undefined}>
          {(p) => <input {...p} type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={fieldClass} required />}
        </Field>
        <Field label="Reference (optional)" hint="Transaction ID or cheque number">
          {(p) => <input {...p} maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} className={fieldClass} />}
        </Field>
      </div>
      <Field label="Note (optional)">
        {(p) => <input {...p} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} />}
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className={primary}>{busy ? "Saving..." : "Save payment"}</button>
    </form>
  );
}

let lineKey = 0;

/** Lines for one or many students. Ticked fee items become the bill's lines; a minus amount is a discount. */
function BillForm({ business, personIds, classId, items, onSaved }) {
  const today = localDay();
  const [period, setPeriod] = useState(periodFor(today));
  const [dueOn, setDueOn] = useState("");
  const [lines, setLines] = useState(() =>
    itemsForClass(items, classId).map((i) => ({ key: "i" + i.id, on: i.frequency === "monthly", custom: false, name: i.name, amount: String(Number(i.amount)), hint: frequencyName(i.frequency) })),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const chosen = lines.filter((l) => l.on);
  const parsed = chosen.map((l) => ({ name: l.name.trim(), amount: parseAmount(l.amount, { allowNegative: true }) }));
  const total = parsed.every((p) => p.amount !== null) ? billTotal(parsed) : null;
  const change = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (discount) => setLines((ls) => [...ls, { key: "c" + ++lineKey, on: true, custom: true, name: discount ? "Discount" : "", amount: discount ? "-" : "", hint: "" }]);

  async function save(e) {
    e.preventDefault();
    if (!period.trim()) return setError("Give the bill a period, like Poush 2083.");
    if (chosen.length === 0) return setError("Tick at least one line.");
    if (parsed.some((p) => !p.name || p.amount === null)) return setError("Each ticked line needs a name and an amount. A discount starts with a minus, like -500.");
    if (total < 0) return setError("The discounts are larger than the fees.");
    if (personIds.length === 0) return setError("Choose at least one student.");
    if (personIds.length > 1 && !window.confirm(`Make ${personIds.length} bills for ${period.trim()}, ${formatRs(total)} each?`)) return;
    setError("");
    setBusy(true);
    const { data, error: err } = await supabase.rpc("create_fee_bills", {
      p_business_id: business.id, p_person_ids: personIds, p_period: period.trim(), p_due_on: dueOn || null, p_lines: parsed, p_note: note.trim(),
    });
    setBusy(false);
    if (err) return setError(feeError(err, "Not saved. Please try again."));
    onSaved(data?.[0] ?? { created: 0, skipped: 0 }, period.trim());
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Period" hint="One bill per student per period, so the same period is never billed twice.">
          {(p) => <input {...p} maxLength={40} value={period} onChange={(e) => setPeriod(e.target.value)} className={fieldClass} required />}
        </Field>
        <Field label="Due date (optional)" hint={dueOn ? formatBS(dueOn) : "Parents get no reminder for a bill without a due date."}>
          {(p) => <input {...p} type="date" min={today} value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={fieldClass} />}
        </Field>
      </div>
      {/* min-w-0: a fieldset is as wide as its content by default, which pushed the amounts off narrow screens. */}
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-medium text-slate-700">Lines</legend>
        {lines.length === 0 && <p className="text-sm text-slate-500">No fee items for this class yet. Add a line below, or add fee items on the Fee items tab.</p>}
        {lines.map((l) => (
          <div key={l.key} className="flex items-center gap-2">
            {l.custom ? (
              <button type="button" aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-sage-100"><X className="h-4 w-4" /></button>
            ) : (
              <label className="grid h-11 w-11 shrink-0 place-items-center"><span className="sr-only">Include {l.name}</span><input type="checkbox" checked={l.on} onChange={(e) => change(l.key, { on: e.target.checked })} /></label>
            )}
            <input aria-label="Line name" maxLength={60} value={l.name} onChange={(e) => change(l.key, { name: e.target.value })} disabled={!l.on} className={inlineField + " min-w-0 flex-1"} placeholder="What it is for" />
            <input aria-label={"Amount for " + (l.name || "this line")} inputMode="decimal" value={l.amount} onChange={(e) => change(l.key, { amount: e.target.value })} disabled={!l.on} className={inlineField + " w-28 shrink-0 text-right tabular-nums"} />
            {l.hint && <span className="hidden w-24 text-xs text-slate-500 sm:block">{l.hint}</span>}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => addLine(false)} className={secondary}><Plus className="h-4 w-4" /> Add a line</button>
          <button type="button" onClick={() => addLine(true)} className={secondary}><Plus className="h-4 w-4" /> Add a discount</button>
        </div>
      </fieldset>
      <Field label="Note on the bill (optional)">
        {(p) => <input {...p} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} />}
      </Field>
      <p className="text-sm font-semibold">
        Total {total === null ? "-" : formatRs(total)}
        {personIds.length > 1 && total !== null && <span className="font-normal text-slate-600"> each · {personIds.length} students · {formatRs(total * personIds.length)} in all</span>}
      </p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className={primary}>{busy ? "Saving..." : personIds.length > 1 ? `Make ${personIds.length} bills` : "Make bill"}</button>
    </form>
  );
}

function BulkBills({ business, school, items, onDone }) {
  const [classId, setClassId] = useState("");
  const [excluded, setExcluded] = useState(() => new Set());
  const [result, setResult] = useState("");
  const cls = school.classes.find((c) => c.id === classId) ?? null;
  const students = cls ? school.studentsOf(cls) : [];
  const chosen = students.filter((s) => !excluded.has(s.id));

  if (school.loading) return <p className="text-sm text-slate-500">Loading...</p>;
  if (school.classes.length === 0) {
    return <p className="glass rounded-2xl p-6 text-sm text-slate-600">Add your classes on the <Link to="/classes" className="underline">Classes</Link> page first.</p>;
  }
  return (
    <section className="glass space-y-4 rounded-2xl p-5">
      <p className="text-sm text-slate-600">
        One bill for each student in a class. A student who already has a bill for the same period is skipped, so making bills twice never charges anyone twice.
      </p>
      <Field label="Class">
        {(p) => (
          <select {...p} value={classId} onChange={(e) => { setClassId(e.target.value); setExcluded(new Set()); setResult(""); }} className={fieldClass}>
            <option value="">Choose a class</option>
            {school.classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
          </select>
        )}
      </Field>
      {result && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{result}</p>}
      {cls && students.length === 0 && <p className="text-sm text-slate-600">No current students in {classLabel(cls)}. Add them on the <Link to="/people" className="underline">People</Link> page.</p>}
      {cls && students.length > 0 && (
        <>
          <details className="rounded-xl ring-1 ring-sage-200">
            <summary className="min-h-11 cursor-pointer px-3 py-2.5 text-sm">{chosen.length} of {students.length} students. Untick anyone you want to bill separately.</summary>
            <ul className="grid gap-1 px-3 pb-3 sm:grid-cols-2">
              {students.map((s) => (
                <li key={s.id}>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" checked={!excluded.has(s.id)} onChange={(e) => setExcluded((ex) => { const next = new Set(ex); if (e.target.checked) next.delete(s.id); else next.add(s.id); return next; })} />
                    {s.roll_no ? s.roll_no + ". " : ""}{s.full_name}
                  </label>
                </li>
              ))}
            </ul>
          </details>
          <BillForm key={classId} business={business} personIds={chosen.map((s) => s.id)} classId={classId} items={items}
            onSaved={(r, period) => {
              setResult(`Made ${r.created} ${r.created === 1 ? "bill" : "bills"} for ${period}.` + (r.skipped ? ` Skipped ${r.skipped}: already billed for ${period}, or no longer at the school.` : ""));
              onDone();
            }} />
        </>
      )}
    </section>
  );
}

function FeeItems({ business, classes, items, onChanged }) {
  const [editing, setEditing] = useState(/** @type {any} */ (null));
  const [message, setMessage] = useState("");
  const groups = [{ id: null, name: "All classes" }, ...classes.map((c) => ({ id: c.id, name: classLabel(c) }))]
    .map((g) => ({ ...g, items: items.filter((i) => (i.class_id ?? null) === g.id) }))
    .filter((g) => g.items.length > 0);

  async function toggle(item) {
    const { error } = await supabase.from("fee_items").update({ active: !item.active }).eq("id", item.id).eq("business_id", business.id);
    setMessage(error ? feeError(error, "Not saved.") : "");
    onChanged();
  }
  async function remove(item) {
    if (!window.confirm(`Delete the fee item "${item.name}"? Bills already made keep their lines.`)) return;
    const { error } = await supabase.from("fee_items").delete().eq("id", item.id).eq("business_id", business.id);
    setMessage(error ? feeError(error, "Not deleted.") : `Deleted "${item.name}".`);
    onChanged();
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Your price list. Ticked monthly items are filled in when you make bills; you can change amounts on each bill.</p>
        <button type="button" className={primary} onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add fee item</button>
      </div>
      {editing && (
        <ItemForm key={editing === "new" ? "new" : editing.id} business={business} classes={classes} item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)} onSaved={(text) => { setEditing(null); setMessage(text); onChanged(); }} />
      )}
      {message && <p role="status" className="text-sm text-forest-800">{message}</p>}
      {items.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">No fee items yet. Add tuition first, then anything else you charge.</div>
      ) : (
        groups.map((g) => (
          <div key={g.id ?? "all"} className="glass rounded-2xl p-4">
            <h2 className="mb-2 text-sm font-semibold text-slate-700">{g.name}</h2>
            <ul className="divide-y divide-sage-200">
              {g.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className={"min-w-0 flex-1 " + (i.active ? "" : "text-slate-400 line-through")}>{i.name}</span>
                  <span className="text-xs text-slate-500">{frequencyName(i.frequency)}</span>
                  <span className="w-28 text-right font-semibold tabular-nums">{formatRs(i.amount)}</span>
                  <label className="flex min-h-11 items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={i.active} onChange={() => toggle(i)} /> In use</label>
                  <button type="button" aria-label={"Edit " + i.name} onClick={() => setEditing(i)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100"><Pencil className="h-4 w-4" /></button>
                  <button type="button" aria-label={"Delete " + i.name} onClick={() => remove(i)} className="grid h-11 w-11 place-items-center rounded-full text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function ItemForm({ business, classes, item, onSaved, onClose }) {
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item ? String(Number(item.amount)) : "");
  const [frequency, setFrequency] = useState(item?.frequency ?? "monthly");
  const [classId, setClassId] = useState(item?.class_id ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    const value = parseAmount(amount);
    if (!name.trim()) return setError("Give the fee a name, like Tuition.");
    if (value === null) return setError("Enter an amount, like 3500.");
    setBusy(true);
    const row = { name: name.trim(), amount: value, frequency, class_id: classId || null };
    const { error: err } = item
      ? await supabase.from("fee_items").update(row).eq("id", item.id).eq("business_id", business.id)
      : await supabase.from("fee_items").insert({ ...row, business_id: business.id });
    setBusy(false);
    if (err) return setError(feeError(err, "Not saved. Please try again."));
    onSaved(item ? "Saved." : `Added "${row.name}".`);
  }

  return (
    <form onSubmit={save} className="glass space-y-3 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{item ? "Edit fee item" : "New fee item"}</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">{(p) => <input {...p} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tuition" className={fieldClass} required />}</Field>
        <Field label="Amount (Rs.)">{(p) => <input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="3500" className={fieldClass} required />}</Field>
        <Field label="How often">
          {(p) => <select {...p} value={frequency} onChange={(e) => setFrequency(e.target.value)} className={fieldClass}>{FREQUENCIES.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>}
        </Field>
        <Field label="For">
          {(p) => (
            <select {...p} value={classId} onChange={(e) => setClassId(e.target.value)} className={fieldClass}>
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
            </select>
          )}
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className={primary}>{busy ? "Saving..." : "Save"}</button>
    </form>
  );
}

/** A printable receipt. Printing shows only this card, on white paper, even in dark mode. */
function Receipt({ business, student, payment, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={"Receipt no. " + payment.receipt_no} onClick={onClose}>
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="light-zone print-area bg-white p-6 text-slate-900">
          <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
            <div className="min-w-0">
              <p className="text-lg font-bold">{business.name}</p>
              {business.location && <p className="text-sm text-slate-600">{business.location}</p>}
              {business.phone && <p className="text-sm text-slate-600">Phone {business.phone}</p>}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold uppercase tracking-wide">Fee receipt</p>
              <p className="text-sm">No. {payment.receipt_no}</p>
            </div>
          </div>
          {payment.voided && (
            <p className="mt-3 rounded-lg border-2 border-red-600 px-3 py-1.5 text-center font-bold text-red-700">VOID{payment.void_reason ? ": " + payment.void_reason : ""}</p>
          )}
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-slate-500">Date</dt><dd>{formatBoth(payment.paid_on)}</dd>
            <dt className="text-slate-500">Student</dt><dd className="font-medium">{student.full_name}</dd>
            {(student.cls || student.roll_no) && (<><dt className="text-slate-500">Class</dt><dd>{[student.cls, student.roll_no && "Roll " + student.roll_no].filter(Boolean).join(" · ")}</dd></>)}
            <dt className="text-slate-500">Paid by</dt><dd>{methodName(payment.method)}{payment.reference ? " · " + payment.reference : ""}</dd>
            {payment.note && (<><dt className="text-slate-500">Note</dt><dd>{payment.note}</dd></>)}
          </dl>
          <div className="mt-4 rounded-xl bg-slate-100 p-4">
            <p className="text-2xl font-bold tabular-nums">{formatRs(payment.amount)}</p>
            <p className="text-sm text-slate-700">{rupeesInWords(payment.amount)}</p>
          </div>
          <div className="mt-10 flex items-end justify-between gap-4 text-sm">
            <p>Received by: {payment.received_by_name || "School office"}</p>
            <p className="border-t border-slate-500 px-6 pt-1">Signature</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-sage-200 p-3">
          <button type="button" className={secondary} onClick={onClose}>Close</button>
          <button type="button" className={primary} onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</button>
        </div>
      </div>
    </div>
  );
}
