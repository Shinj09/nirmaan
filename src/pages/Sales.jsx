import PageHeader from "../components/ui/PageHeader.jsx";
import { PageSkeleton } from "../components/ui/Skeleton.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { useShell, useWhileShown } from "../contexts/ShellContext.js";
import { Minus, Plus, Search, X } from "lucide-react";
import { hasModule } from "../platform/registry.js";
import { supabase } from "../lib/supabase.js";
import { Badge, Card, Field, fieldClass } from "../components/ui/Card.jsx";
import { formatRs, parseAmount, sumAmounts } from "../lib/fees.js";
import { formatBS } from "../lib/bsDate.js";
import { addDays, booksCall, nepalToday, recentSales } from "../lib/books.js";
import { sellable } from "../lib/tables.js";
import PartPaid, { partProblem } from "../components/orders/PartPaid.jsx";
import { primary, quiet } from "../components/analytics/AddEntry.jsx";

// /sales: sales at the counter, for the whole team of every business that is not a school (migration 0039).

const METHODS = [["cash", "Cash"], ["bank", "QR, wallet or bank"], ["part", "Pays a part now"], ["credit", "Pays later"]];
/** How a saved sale was paid, in words. */
const howPaid = (/** @type {any} */ s) => (Number(s.paid_now) > 0 ? `${formatRs(s.paid_now)} ${s.paid_method === "cash" ? "cash" : "QR, wallet or bank"}, ${formatRs(sumAmounts([s.total, -s.paid_now]))} on credit` : METHODS.find(([m]) => m === s.method)?.[1]);

function NewSale({ business, items, onSaved }) {
  const today = nepalToday();
  const id = useRef(crypto.randomUUID()); // the same for a retry, so a sale is never saved twice
  const [lines, setLines] = useState(/** @type {any[]} */ ([]));
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("cash");
  const [day, setDay] = useState(today);
  const [note, setNote] = useState("");
  const [who, setWho] = useState("");
  const [phone, setPhone] = useState("");
  const [paid, setPaid] = useState("");
  const [paidBy, setPaidBy] = useState("cash");
  const owes = method === "credit" || method === "part";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const words = search.trim().toLowerCase();
  const shown = items.filter((i) => i.left !== 0 && i.name.toLowerCase().includes(words)).slice(0, 12);
  const change = (/** @type {string} */ key, /** @type {object} */ part) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...part } : l)));
  const total = sumAmounts(lines.map((l) => (parseAmount(l.price) ?? 0) * l.quantity));
  const add = (/** @type {any} */ i) => {
    setError("");
    const have = lines.find((l) => l.key === i.key);
    if (have) change(i.key, { quantity: Math.min(have.quantity + 1, i.left ?? 999) });
    else setLines([...lines, { ...i, price: i.price === null ? "" : String(Number(i.price)), quantity: 1 }]);
  };

  async function save(e) {
    e.preventDefault();
    if (!lines.length) return setError("Tap what was sold first.");
    if (lines.some((l) => parseAmount(l.price) === null || !l.name.trim())) return setError("Every line needs a name and a price.");
    const wrong = method === "part" && partProblem(paid, total);
    if (wrong) return setError(wrong);
    if (owes && who.trim().length < 2) return setError("Write the name of who pays later.");
    setBusy(true);
    setError("");
    const r = await booksCall("record_sale", {
      p_business: business.id, p_id: id.current, p_method: owes ? "credit" : method, p_day: day, p_note: note, ...(owes && { p_customer: who.trim(), p_phone: phone.trim() }), ...(method === "part" && { p_paid: parseAmount(paid), p_paid_method: paidBy }),
      p_items: lines.map((l) => ({ kind: l.kind, id: l.id, variant: l.variant, name: l.name, price: String(parseAmount(l.price)), quantity: String(l.quantity) })),
    }, "Not saved. Please try again.");
    setBusy(false);
    if (r.error) return setError(r.error);
    onSaved(`Sale no. ${r.data} saved: ${formatRs(total)}.`);
  }

  return (
    <form onSubmit={save} data-unsaved={lines.length > 0} className="space-y-5">
      <Card as="section" className="!p-4 sm:!p-6">
        <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" aria-hidden="true" />
          <input type="search" aria-label="Search what was sold" placeholder="Search what was sold" className={fieldClass + " pl-10"} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} /></div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {shown.map((i) => <button key={i.key} type="button" onClick={() => add(i)} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-sage-200 px-3.5 py-2 text-left text-sm hover:bg-sage-100"><span className="min-w-0 truncate">{i.name}{i.left !== null && <span className="text-slate-500"> · {i.left} left</span>}</span><span className="shrink-0 text-slate-600">{i.price === null ? "" : formatRs(i.price)}</span></button>)}
        </div>
        <button type="button" className={quiet + " mt-3"} onClick={() => setLines([...lines, { key: crypto.randomUUID(), kind: "other", name: search.trim(), price: "", quantity: 1, left: null }])}><Plus className="h-4 w-4" aria-hidden="true" /> Something else</button>
      </Card>
      {lines.length > 0 && (
        <Card as="section" className="space-y-4 !p-4 sm:!p-6">
          <ul className="divide-y divide-sage-200">
            {lines.map((l) => (
              <li key={l.key} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                {l.kind === "other" ? <input aria-label="What was sold" placeholder="What was sold" maxLength={80} className={fieldClass + " !w-auto min-w-0 flex-1 basis-40"} value={l.name} onChange={(e) => change(l.key, { name: e.target.value })} /> : <span className="min-w-0 flex-1 basis-40 font-medium">{l.name}</span>}
                <span className="flex items-center"><button type="button" aria-label={`One less ${l.name}`} disabled={l.quantity <= 1} onClick={() => change(l.key, { quantity: l.quantity - 1 })} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100 disabled:opacity-40"><Minus className="h-4 w-4" /></button><b className="w-7 text-center tabular-nums">{l.quantity}</b><button type="button" aria-label={`One more ${l.name}`} disabled={l.quantity >= (l.left ?? 999)} onClick={() => change(l.key, { quantity: l.quantity + 1 })} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100 disabled:opacity-40"><Plus className="h-4 w-4" /></button></span>
                <input aria-label={`Price of one ${l.name}`} placeholder="Price" inputMode="decimal" className={fieldClass + " !w-24 text-right"} value={l.price} onChange={(e) => change(l.key, { price: e.target.value })} />
                <button type="button" aria-label={`Remove ${l.name}`} onClick={() => setLines(lines.filter((x) => x.key !== l.key))} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sage-100"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2" role="group" aria-label="How it was paid">{METHODS.map(([m, name]) => <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={"min-h-11 rounded-full px-4 text-sm " + (method === m ? "bg-forest-900 text-white" : "ring-1 ring-sage-300 hover:bg-sage-100")}>{name}</button>)}</div>
          {method === "part" && <PartPaid total={total} paid={paid} onPaid={setPaid} method={paidBy} onMethod={setPaidBy} />}
          <div className="grid gap-3 sm:grid-cols-2">
            {owes && <Field label={method === "part" ? "Who pays the rest later" : "Who pays later"}>{(p) => <input {...p} autoComplete="off" maxLength={100} className={fieldClass} value={who} onChange={(e) => setWho(e.target.value)} />}</Field>}
            {owes && <Field label="Phone (optional)">{(p) => <input {...p} type="tel" autoComplete="off" maxLength={20} className={fieldClass} value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>}
            <Field label="Day" hint={formatBS(day)}>{(p) => <input {...p} type="date" required min={addDays(today, -30)} max={today} className={fieldClass} value={day} onChange={(e) => setDay(e.target.value)} />}</Field>
            <Field label="Note (optional)">{(p) => <input {...p} maxLength={200} className={fieldClass} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          </div>
          <div className="flex items-center justify-between gap-3"><p className="text-xl font-bold">{formatRs(total)}</p><button disabled={busy} className={primary}>{busy ? "Saving..." : "Save the sale"}</button></div>
        </Card>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

export default function Sales() {
  const whileShown = useWhileShown();
  const { business, role, ready } = useShell();
  const allowed = Boolean(business && hasModule(business, "core.customers"));
  const booking = Boolean(business && hasModule(business, "service.bookings"));
  const isAdmin = role === "owner" || role === "admin";
  const businessId = business?.id;
  const [items, setItems] = useState(/** @type {any[]} */ ([]));
  const [sales, setSales] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [round, setRound] = useState(0); // a new form after every sale

  const load = useCallback(async () => {
    const [p, s, r] = await Promise.all([
      supabase.from("products").select("id, name, price, product_variants(id, size, colour, stock)").eq("business_id", businessId).order("sort_order").order("name").limit(1000),
      booking ? supabase.from("booking_services").select("id, name, price").eq("business_id", businessId).eq("is_active", true).order("sort_order") : { data: [], error: null },
      recentSales(businessId),
    ]);
    setItems(sellable(p.data ?? [], s.data ?? []));
    setSales(r.rows);
    setError(r.error || (p.error || s.error ? "Could not load your items. Please try again." : ""));
  }, [businessId, booking]);
  useEffect(() => {
    if (!allowed) return;
    load();
    return whileShown(load);
  }, [allowed, load, whileShown]);

  async function cancel(sale) {
    const reason = window.prompt(`Why is sale no. ${sale.sale_no} (${formatRs(sale.total)}) cancelled? It stays on the list, crossed out.`);
    if (reason === null) return;
    const r = await booksCall("void_sale", { p_sale: sale.id, p_reason: reason }, "Not cancelled. Please try again.");
    if (r.error) return setError(r.error);
    setMessage(`Sale no. ${sale.sale_no} cancelled.`);
    load();
  }

  if (!ready) return <PageSkeleton />;
  if (!allowed) return <p className="p-6 text-sm text-slate-600">Schools record money under Fees, or by hand in the journal.</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Record a sale" text={<>For customers at your counter. Paid website orders{booking && " and finished bookings"} are counted already, so do not add them here.</>} />
      {message && <p role="status" className="text-sm font-medium text-forest-800">{message}</p>}
      <NewSale key={round} business={business} items={items} onSaved={(text) => { setMessage(text); setRound(round + 1); load(); window.scrollTo?.({ top: 0 }); }} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {sales && sales.length > 0 && (
        <Card as="section" className="!p-4 sm:!p-6">
          <h2 className="font-semibold">{isAdmin ? "Latest sales" : "Your latest sales"}</h2>
          <ul className="divide-y divide-sage-200 text-sm">
            {sales.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0"><p className={"break-words " + (s.voided_at ? "text-slate-500 line-through" : "")}>{s.sale_no}. {s.sale_items.map((i) => (i.quantity > 1 ? i.quantity + " x " : "") + i.name).join(", ")}</p>
                  <p className="text-xs text-slate-500">{[formatBS(s.sold_on), howPaid(s), s.customer_name, s.sold_by_name, s.note].filter(Boolean).join(" · ")}</p>
                  {s.voided_at && <Badge tone="bad" className="mt-1">Cancelled: {s.void_reason}</Badge>}</div>
                <div className="shrink-0 text-right"><b className={s.voided_at ? "text-slate-500 line-through" : ""}>{formatRs(s.total)}</b>{isAdmin && !s.voided_at && <button type="button" onClick={() => cancel(s)} className="block min-h-11 w-full text-right text-xs font-medium text-red-700 hover:underline">Cancel</button>}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
