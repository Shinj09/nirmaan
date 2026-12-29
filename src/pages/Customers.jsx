import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ChevronDown, MessageCircle, Phone, Search, UserPlus } from "lucide-react";
import { Card, Field, fieldClass } from "../components/ui/Card.jsx";
import { hasModule } from "../platform/registry.js";
import { phoneLinks } from "../lib/admissions.js";
import { ORDER_STATUS } from "../lib/payments.js";
import { PAGE, contactDay, contactSummary, customerHistory, forgetCustomer, lastSeen, listCustomers, saveCustomer } from "../lib/customers.js";

// Everyone who ordered, booked or wrote, joined by phone number, for the owner and admins (migration 0036).

const money = (/** @type {number} */ n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const KIND = { order: "Order", booking: "Booking", enquiry: "Enquiry" };
const statusName = (/** @type {any} */ h) => (h.kind === "order" && ORDER_STATUS[h.status]?.name) || h.status.replace("_", " ").replace(/^./, (/** @type {string} */ c) => c.toUpperCase());
const primary = "min-h-11 rounded-xl bg-forest-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50";
const quiet = "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-sage-300 px-4 py-2 text-sm font-medium hover:bg-sage-100 disabled:opacity-50";

/** The form for a new customer, and for the name, email and note of a known one. The phone number decides who it is, so it stays. */
function CustomerForm({ businessId, customer = null, onSaved, onCancel }) {
  const [form, setForm] = useState({ name: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "", note: customer?.note ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (/** @type {string} */ k, /** @type {string} */ v) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const problem = await saveCustomer(businessId, form, !customer);
    setBusy(false);
    if (problem) return setError(problem);
    onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">{(p) => <input {...p} className={fieldClass} required maxLength={100} value={form.name} onChange={(e) => update("name", e.target.value)} />}</Field>
        {!customer && <Field label="Phone">{(p) => <input {...p} className={fieldClass} required inputMode="tel" maxLength={20} placeholder="98XXXXXXXX" value={form.phone} onChange={(e) => update("phone", e.target.value)} />}</Field>}
        <Field label="Email (optional)">{(p) => <input {...p} type="email" className={fieldClass} maxLength={100} value={form.email} onChange={(e) => update("email", e.target.value)} />}</Field>
      </div>
      <Field label="Note (optional)" hint="Only the owner and admins see it. Write what helps you serve them, nothing you would not say to them.">
        {(p) => <textarea {...p} className={fieldClass} rows={2} maxLength={1000} placeholder="For example: prefers mornings" value={form.note} onChange={(e) => update("note", e.target.value)} />}
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={primary}>{busy ? "Saving..." : "Save"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={quiet}>Cancel</button>
      </div>
    </form>
  );
}

function CustomerRow({ businessId, c, onChanged }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState(/** @type {{ rows: any[], error: string } | null} */ (null));
  const [error, setError] = useState("");
  const panel = useId();
  const links = phoneLinks(c.phone);

  function toggle() {
    setOpen(!open);
    if (!open && !history?.rows.length) customerHistory(businessId, c.phone_key).then(setHistory);
  }

  async function forget() {
    const gone = Number(c.orders) + Number(c.bookings) + Number(c.enquiries) === 0;
    if (!window.confirm(gone ? `Remove ${c.name} from your list?` : `Remove the name, email and note you saved for ${c.name}? Their orders, bookings and enquiries stay.`)) return;
    const problem = await forgetCustomer(businessId, c.phone_key);
    if (problem) return setError(problem);
    onChanged();
  }

  return (
    <li className="py-1">
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={toggle} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-sage-100">
        <span className="min-w-0">
          <span className="block truncate font-medium">{c.name}</span>
          <span className="block truncate text-xs text-slate-600">{contactSummary(c)}{c.note && " · has a note"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-right">
          <span>
            {Number(c.spent) > 0 && <span className="block text-sm font-semibold">{money(c.spent)}</span>}
            <span className="block text-xs text-slate-500">{lastSeen(c.last_at)}</span>
          </span>
          <ChevronDown className={"h-4 w-4 text-slate-500 transition-transform " + (open ? "rotate-180" : "")} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div id={panel} className="space-y-4 px-2 pb-4 pt-2 text-sm">
          {editing ? (
            <CustomerForm businessId={businessId} customer={c} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged(); }} />
          ) : (
            <>
              {c.note && <p className="whitespace-pre-line break-words rounded-xl bg-amber-50 p-3 text-slate-900">{c.note}</p>}
              {c.email && <p className="break-words text-slate-600">{c.email}</p>}
              <div className="flex flex-wrap gap-2">
                {links && <a href={links.tel} className={quiet}><Phone className="h-4 w-4" aria-hidden="true" /> {c.phone}</a>}
                {links && <a href={links.whatsapp} target="_blank" rel="noreferrer" className={quiet}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
                <button type="button" onClick={() => setEditing(true)} className={quiet}>{c.saved ? "Edit" : "Add a note"}</button>
                {c.saved && <button type="button" onClick={forget} className={quiet + " text-red-700"}>Remove</button>}
              </div>
            </>
          )}
          {error && <p role="alert" className="text-red-600">{error}</p>}
          {history === null && <p className="text-slate-600">Loading the history...</p>}
          {history?.error && <p role="alert" className="text-red-600">{history.error}</p>}
          {history && history.rows.length > 0 && (
            <ul className="divide-y divide-sage-200 rounded-xl border border-sage-200 px-3">
              {history.rows.map((h) => (
                <li key={h.kind + h.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0 truncate">{KIND[h.kind]} {h.label}</span>
                  <span className="shrink-0 text-xs text-slate-600 sm:text-right">{Number(h.amount) > 0 && <b className="mr-2 text-slate-900">{money(h.amount)}</b>}{statusName(h)} · {contactDay(h.at)}</span>
                </li>
              ))}
            </ul>
          )}
          {history?.rows.length === 50 && <p className="text-xs text-slate-500">Only the latest 50 are shown.</p>}
        </div>
      )}
    </li>
  );
}

export default function Customers() {
  const { business, role, ready } = useOutletContext();
  const allowed = Boolean(business && hasModule(business, "core.customers") && (role === "owner" || role === "admin"));
  const businessId = business?.id;
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0); // answers to older questions are ignored

  const load = useCallback(async (offset = 0) => {
    const mine = ++asked.current;
    setBusy(true);
    const res = await listCustomers(businessId, { search, sort, offset });
    if (mine !== asked.current) return;
    setBusy(false);
    setError(res.error);
    if (res.error) return;
    // Somebody new may have moved the list along since the last page, so nobody is shown twice.
    setRows((old) => (offset && old ? [...old, ...res.rows.filter((r) => !old.some((o) => o.phone_key === r.phone_key))] : res.rows));
  }, [businessId, search, sort]);

  useEffect(() => {
    if (!allowed) return;
    const timer = setTimeout(() => load(), search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [allowed, load, search]);

  if (!ready) return <p className="p-6 text-sm text-slate-600">Loading...</p>;
  if (!business) return <p className="p-6 text-sm text-slate-600">Create your business first on the Overview page.</p>;
  if (!hasModule(business, "core.customers")) return <p className="p-6 text-sm text-slate-600">Schools find families under People and Admissions.</p>;
  if (!allowed) return <p className="p-6 text-sm text-slate-600">Only the owner and admins can see customers.</p>;

  const total = Number(rows?.[0]?.total ?? 0);
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Customers</h1>
          <p className="text-sm text-slate-600">Everyone who ordered, booked or wrote to you. The same phone number counts as one customer.</p>
        </div>
        <button type="button" onClick={() => setAdding(!adding)} className={primary + " inline-flex items-center gap-2"}><UserPlus className="h-4 w-4" aria-hidden="true" /> Add a customer</button>
      </header>

      {adding && (
        <Card>
          <h2 className="mb-3 font-semibold">New customer</h2>
          <CustomerForm businessId={businessId} onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap gap-3">
          <label className="relative min-w-48 flex-1">
            <span className="sr-only">Search by name or phone number</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input type="search" className={fieldClass + " pl-9"} maxLength={100} placeholder="Name or phone number" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <select aria-label="Sort by" className={fieldClass + " !w-auto"} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Latest first</option>
            <option value="spent">Spent most first</option>
          </select>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        {!rows && !error && <p className="mt-4 text-sm text-slate-600">Loading...</p>}
        {rows?.length === 0 && <p className="mt-4 text-sm text-slate-600">{search ? "Nobody found." : "No customers yet. They appear here by themselves with the first order, booking or enquiry."}</p>}
        {rows && rows.length > 0 && (
          <>
            <p role="status" className="mt-4 text-xs text-slate-500">{total} {total === 1 ? "customer" : "customers"}</p>
            <ul className="mt-1 divide-y divide-sage-200">
              {rows.map((c) => <CustomerRow key={c.phone_key} businessId={businessId} c={c} onChanged={() => load()} />)}
            </ul>
            {rows.length < total && <button type="button" disabled={busy} onClick={() => load(rows.length)} className={quiet + " mt-4"}>{busy ? "Loading..." : `Show ${Math.min(PAGE, total - rows.length)} more`}</button>}
          </>
        )}
        <p className="mt-4 text-xs text-slate-500">Money counts confirmed orders and finished bookings at their listed price. Unpaid and cancelled orders are left out.</p>
      </Card>
    </div>
  );
}
