import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Minus, Plus, Search } from "lucide-react";
import { useWhileShown } from "../../contexts/ShellContext.js";
import { booksCall } from "../../lib/books.js";
import { formatRs, parseAmount, sumAmounts } from "../../lib/fees.js";
import { unlessSame } from "../../lib/same.js";
import { MAX_TABLES, billSum, loadMenu, loadTables, openFor } from "../../lib/tables.js";
import { primary, quiet } from "../analytics/AddEntry.jsx";
import { Card, Field, fieldClass } from "../ui/Card.jsx";
import Modal from "../ui/Modal.jsx";
import PartPaid, { partProblem } from "./PartPaid.jsx";
import { ListSkeleton } from "../ui/Skeleton.jsx";

// The tables of a restaurant: what each one ordered, and closing it as paid or on credit. The whole team uses it at once,
// so the database holds the bills and every phone asks for them again and again (migration 0044).

const round = "grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-sage-100 disabled:opacity-40";

function Count({ name, value, onChange, busy = false }) {
  return (
    <span className="flex items-center">
      <button type="button" disabled={busy} aria-label={`One less ${name}`} onClick={() => onChange(value - 1)} className={round}><Minus className="h-4 w-4" aria-hidden="true" /></button>
      <b className="w-7 text-center tabular-nums">{value}</b>
      <button type="button" disabled={busy || value >= 999} aria-label={`One more ${name}`} onClick={() => onChange(value + 1)} className={round}><Plus className="h-4 w-4" aria-hidden="true" /></button>
    </span>
  );
}

function HowMany({ business, now, onSaved, onClose = undefined }) {
  const [count, setCount] = useState(now ? String(now) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e) {
    e.preventDefault();
    const n = Number(count);
    if (!/^\d{1,3}$/.test(count.trim()) || n < 1 || n > MAX_TABLES) return setError(`Type a number from 1 to ${MAX_TABLES}.`);
    setBusy(true);
    const r = await booksCall("set_tables", { p_business: business.id, p_tables: n }, "Not saved. Please try again.");
    setBusy(false);
    if (r.error) return setError(r.error);
    onSaved();
  }
  return (
    <Card as="section">
      <form onSubmit={save} className="space-y-4">
        <Field label="How many tables do you have?" error={error}>{(p) => <input {...p} inputMode="numeric" autoComplete="off" maxLength={3} className={fieldClass + " max-w-32"} value={count} onChange={(e) => setCount(e.target.value)} />}</Field>
        <div className="flex gap-2"><button disabled={busy} className={primary}>{busy ? "Saving..." : "Show my tables"}</button>{onClose && <button type="button" onClick={onClose} className={quiet}>Back</button>}</div>
      </form>
    </Card>
  );
}

/** Choosing what a table ordered. Nothing is sent until it is saved, so a wrong tap costs nothing. */
function AddItems({ business, table, menu, draft, setDraft, onSaved }) {
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const words = search.trim().toLowerCase();
  const found = menu.filter((i) => i.name.toLowerCase().includes(words));
  const change = (/** @type {string} */ key, /** @type {object} */ part) => setDraft((all) => all.map((l) => (l.key === key ? { ...l, ...part } : l)));
  const add = (/** @type {any} */ i) => {
    setError("");
    setDraft((all) => (all.some((l) => l.key === i.key) ? all.map((l) => (l.key === i.key ? { ...l, quantity: Math.min(999, l.quantity + 1) } : l)) : [...all, { ...i, line: crypto.randomUUID(), quantity: 1 }]));
  };

  async function save() {
    if (draft.some((l) => !l.name.trim() || parseAmount(l.price) === null)) return setError("Every line needs a name and a price.");
    setBusy(true);
    setError("");
    const r = await booksCall("add_to_table", {
      p_business: business.id, p_table: table,
      p_items: draft.map((l) => ({ line: l.line, id: l.id ?? null, variant: l.variant ?? null, name: l.name.trim(), price: String(parseAmount(l.price)), quantity: String(l.quantity) })),
    }, "Not added. Please try again.");
    setBusy(false);
    if (r.error) return setError(r.error);
    setSearch("");
    onSaved();
  }

  return (
    <Card as="section" className="space-y-3 !p-4 sm:!p-6">
      <h3 className="font-semibold">Add from the menu</h3>
      {draft.length > 0 && (
        <div className="space-y-3 rounded-xl bg-sage-100 p-3">
          <ul className="divide-y divide-sage-200">
            {draft.map((l) => (
              <li key={l.key} className="flex flex-wrap items-center gap-2 py-1 text-sm">
                {l.id ? <span className="min-w-0 flex-1 font-medium">{l.name}</span> : <>
                  <input aria-label="What it is" placeholder="What it is" maxLength={80} className={fieldClass + " !w-auto min-w-0 flex-1 basis-32"} value={l.name} onChange={(e) => change(l.key, { name: e.target.value })} />
                  <input aria-label="Price of one" placeholder="Price" inputMode="decimal" className={fieldClass + " !w-20 text-right"} value={l.price} onChange={(e) => change(l.key, { price: e.target.value })} /></>}
                <Count name={l.name || "of this"} value={l.quantity} busy={busy} onChange={(n) => (n < 1 ? setDraft((all) => all.filter((x) => x.key !== l.key)) : change(l.key, { quantity: n }))} />
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy} onClick={save} className={primary + " w-full"}>{busy ? "Adding..." : `Add to table ${table} · ${formatRs(sumAmounts(draft.map((l) => (parseAmount(l.price) ?? 0) * l.quantity)))}`}</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" aria-hidden="true" />
        <input type="search" aria-label="Search the menu" placeholder="Search the menu" className={fieldClass + " pl-10"} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="grid gap-2 sm:grid-cols-2">
        {found.slice(0, 60).map((i) => <button key={i.key} type="button" disabled={busy} onClick={() => add(i)} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-sage-200 px-3.5 py-2 text-left text-sm hover:bg-sage-100"><span className="min-w-0 truncate">{i.name}</span><span className="shrink-0 text-slate-600">{formatRs(i.price)}</span></button>)}
      </div>
      {found.length > 60 && <p className="text-xs text-slate-500">The first 60 of {found.length}. Search to find the others.</p>}
      {menu.length === 0 && <p className="text-sm text-slate-600">Nothing on your menu is in stock. Add items on the Menu page, or use the button below.</p>}
      <button type="button" disabled={busy} className={quiet} onClick={() => setDraft((all) => [...all, { key: crypto.randomUUID(), line: crypto.randomUUID(), name: search.trim(), price: "", quantity: 1 }])}><Plus className="h-4 w-4" aria-hidden="true" /> Something else</button>
    </Card>
  );
}

/** Closing a table. The total that is shown goes along: if it changed meanwhile, the database says no. */
function Settle({ business, bill, how, onClose, onDone, onChanged }) {
  const part = how === "part";
  const credit = how !== "paid";
  const [paid, setPaid] = useState("");
  const [paidBy, setPaidBy] = useState("cash");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [total] = useState(() => billSum(bill.table_items));
  async function settle(/** @type {string} */ method) {
    setBusy(true);
    setError("");
    const r = await booksCall("settle_table", { p_business: business.id, p_bill: bill.id, p_method: method, p_total: total, p_customer: name.trim(), p_phone: phone.trim(), ...(part && { p_paid: parseAmount(paid), p_paid_method: paidBy }) }, "Not saved. Please try again.");
    setBusy(false);
    if (r.error) {
      onChanged();
      return setError(r.error);
    }
    onDone(credit ? `Table ${bill.table_no} is free. ${part ? `${formatRs(parseAmount(paid))} paid, ` : ""}${name.trim()} owes ${formatRs(sumAmounts([total, part ? -(parseAmount(paid) ?? 0) : 0]))}.` : `Table ${bill.table_no} is free. Sale no. ${r.data}, ${formatRs(total)}.`);
  }
  return (
    <Modal title={part ? `Table ${bill.table_no} pays a part` : credit ? `Table ${bill.table_no} pays later` : `Table ${bill.table_no} paid`} onClose={onClose}>
      <p className="text-3xl font-bold">{formatRs(total)}</p>
      {credit ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const wrong = part && partProblem(paid, total); if (wrong) setError(wrong); else if (name.trim().length < 2) setError("Write the name of who pays later."); else settle("credit"); }}>
          {part && <PartPaid total={total} paid={paid} onPaid={setPaid} method={paidBy} onMethod={setPaidBy} />}
          <Field label={part ? "Who pays the rest later" : "Who pays later"}>{(p) => <input {...p} autoComplete="off" maxLength={100} className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Phone (optional)" hint="Helps when two people have the same name">{(p) => <input {...p} type="tel" autoComplete="off" maxLength={20} className={fieldClass} value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={primary + " w-full"}>{busy ? "Saving..." : part ? "Save" : "Save as credit"}</button>
        </form>
      ) : (
        <>
          <p className="text-sm text-slate-600">How did they pay? Tap it only when you have the money.</p>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => settle("cash")} className={primary}>Cash</button>
            <button type="button" disabled={busy} onClick={() => settle("bank")} className={primary}>QR, wallet or bank</button>
          </div>
        </>
      )}
    </Modal>
  );
}

function OneTable({ business, table, bill, menu, reload, onBack, onClosed }) {
  const [draft, setDraft] = useState(/** @type {any[]} */ ([]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(/** @type {"paid" | "part" | "credit" | null} */ (null));
  const top = useRef(/** @type {HTMLHeadingElement | null} */ (null));
  useEffect(() => top.current?.focus(), []);

  async function change(/** @type {any} */ item, /** @type {number} */ quantity) {
    if (quantity < 1 && !window.confirm(`Take ${item.name} off the bill?`)) return;
    setBusy(true);
    setError("");
    const r = await booksCall("change_table_item", { p_item: item.id, p_quantity: quantity }, "Not changed. Please try again.");
    await reload();
    setBusy(false);
    setError(r.error);
  }
  return (
    <div className="space-y-4" data-unsaved={draft.length > 0}>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="All tables" onClick={() => { if (!draft.length || window.confirm("The items you chose are not added yet. Leave them?")) onBack(); }} className={round}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
        <h2 ref={top} tabIndex={-1} className="text-xl font-bold outline-none">Table {table}</h2>
        <span className="text-sm text-slate-600">{bill ? `open for ${openFor(bill.opened_at)}` : "free"}</span>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {bill && (
        <Card as="section" className="!p-4 sm:!p-6">
          <ul className="divide-y divide-sage-200">
            {bill.table_items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
                <div className="min-w-0 flex-1"><p className="break-words font-medium">{i.name}</p><p className="text-xs text-slate-500">{[formatRs(i.unit_price) + " each", i.added_by_name].filter(Boolean).join(" · ")}</p></div>
                <Count name={i.name} value={i.quantity} busy={busy} onChange={(n) => change(i, n)} />
                <span className="w-20 shrink-0 text-right tabular-nums">{formatRs(Number(i.unit_price) * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-sage-200 pt-3 text-lg font-bold"><span>Total</span><span>{formatRs(billSum(bill.table_items))}</span></p>
          {draft.length > 0 ? <p className="mt-3 text-sm text-slate-600">Add the items you chose first. Then you can close the table.</p> : (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button type="button" disabled={busy} onClick={() => setClosing("paid")} className={primary + " col-span-2 sm:col-span-1"}>Mark paid</button>
              <button type="button" disabled={busy} onClick={() => setClosing("part")} className={quiet}>Part paid</button>
              <button type="button" disabled={busy} onClick={() => setClosing("credit")} className={quiet}>Credit</button>
            </div>
          )}
        </Card>
      )}
      <AddItems business={business} table={table} menu={menu} draft={draft} setDraft={setDraft} onSaved={() => { setDraft([]); reload(); }} />
      <AnimatePresence>
        {closing && bill && <Settle key={closing} business={business} bill={bill} how={closing} onClose={() => setClosing(null)} onDone={onClosed} onChanged={reload} />}
      </AnimatePresence>
    </div>
  );
}

/** @param {{ business: any, isAdmin: boolean, table: number, onTable: (n: number) => void }} props table 0 shows all of them */
export default function Tables({ business, isAdmin, table, onTable }) {
  const whileShown = useWhileShown();
  const [data, setData] = useState(/** @type {{ tables: number, bills: import("../../lib/tables.js").Bill[] } | null} */ (null));
  const [menu, setMenu] = useState(/** @type {any[]} */ ([]));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [changing, setChanging] = useState(false);
  const newest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++newest.current;
    const { error: failed, ...next } = await loadTables(business.id);
    if (turn !== newest.current) return; // an older answer must not put back what was just changed
    setError(failed);
    if (!failed) setData(unlessSame(next));
  }, [business.id]);
  useEffect(() => {
    load();
    return whileShown(load, 8000);
  }, [load, whileShown]);
  useEffect(() => {
    let open = true;
    loadMenu(business.id).then((r) => {
      if (!open) return;
      setMenu(r.items);
      if (r.error) setError(r.error);
    });
    return () => { open = false; };
  }, [business.id, table]);

  const problem = error && <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!data) return problem || <ListSkeleton />;
  if (!data.tables && !isAdmin) return <p className="text-sm text-slate-600">There are no tables yet. The owner or an admin sets how many there are.</p>;
  if (!data.tables || changing) return <HowMany business={business} now={data.tables} onSaved={() => { setChanging(false); load(); }} onClose={data.tables ? () => setChanging(false) : undefined} />;

  const bills = new Map(data.bills.map((b) => [b.table_no, b]));
  if (table >= 1 && table <= data.tables) {
    return (
      <>{problem}
        <OneTable key={table} business={business} table={table} bill={bills.get(table)} menu={menu} reload={load} onBack={() => onTable(0)}
          onClosed={(text) => { setMessage(text); onTable(0); load(); }} /></>
    );
  }
  return (
    <div className="space-y-4">
      {message && <p role="status" className="text-sm font-medium text-forest-800">{message}</p>}
      {problem}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">{data.bills.length ? `${data.bills.length} of ${data.tables} tables in use, ${formatRs(sumAmounts(data.bills.map((b) => billSum(b.table_items))))} open` : "All tables are free."}</p>
        {isAdmin && <button type="button" onClick={() => { setMessage(""); setChanging(true); }} className={quiet}>Number of tables</button>}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: data.tables }, (_, i) => i + 1).map((n) => {
          const bill = bills.get(n);
          return (
            <button key={n} type="button" onClick={() => { setMessage(""); onTable(n); }}
              className={"min-h-24 rounded-2xl border p-4 text-left shadow-sm transition-colors " + (bill ? "border-amber-500 bg-amber-100 text-amber-800" : "border-sage-200 bg-white hover:bg-sage-100")}>
              <span className="block font-semibold">Table {n}</span>
              {bill ? <><span className="mt-1 block text-lg font-bold tabular-nums">{formatRs(billSum(bill.table_items))}</span><span className="block text-xs">open for {openFor(bill.opened_at)}</span></> : <span className="mt-1 block text-sm text-slate-600">Free</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
