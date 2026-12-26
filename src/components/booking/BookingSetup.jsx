import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { WEEKDAYS, bookPath, bookingError, checkService, duration, hoursProblem, nepalDay, servicePrice, shortDay, suggestedHours } from "../../lib/booking.js";
import { Badge, Field, fieldClass } from "../ui/Card.jsx";

// The owner's booking setup: open or closed, services, opening hours, closed days and who takes bookings.
// Row Level Security (migration 0024) lets only the owner and admins save any of it.

const primary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60";
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-sage-300 hover:bg-sage-100 disabled:opacity-60";
const box = "glass space-y-4 rounded-2xl p-5";

/** Runs a save, shows its error in plain words, then reloads. */
function useSave(onSaved) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(call) {
    setBusy(true);
    setError("");
    const { error: failed } = await call;
    if (failed) setError(bookingError(failed, "Could not save. Please try again."));
    else await onSaved();
    setBusy(false);
    return !failed;
  }
  return { busy, error, setError, save };
}

export default function BookingSetup({ business, setup, onSaved }) {
  return (
    <div className="space-y-5">
      <OpenOrClosed business={business} setup={setup} onSaved={onSaved} />
      <Services businessId={business.id} services={setup.services} onSaved={onSaved} />
      <Hours businessId={business.id} settings={setup.settings} onSaved={onSaved} />
      {setup.settings && <Reminders businessId={business.id} on={setup.settings.evening_alert} onSaved={onSaved} />}
      <Staff businessId={business.id} staff={setup.staff} onSaved={onSaved} />
      <ClosedDays businessId={business.id} days={setup.closedDays} onSaved={onSaved} />
    </div>
  );
}

function OpenOrClosed({ business, setup, onSaved }) {
  const { busy, error, setError, save } = useSave(onSaved);
  const [copied, setCopied] = useState(false);
  const open = Boolean(setup.settings?.is_open);
  const link = window.location.origin + bookPath(business.slug);
  const missing = [!setup.services.some((s) => s.is_active) && "add a service", !setup.settings && "save your opening hours"].filter(Boolean);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy. Select the link and copy it yourself.");
    }
  }

  return (
    <section className={box}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Online booking</h2>
          <p className="text-sm text-slate-600">
            {open ? "Open. Customers can ask for a free time, and your published website links to the booking page." : "Closed. Nobody can ask for a time online."}
          </p>
        </div>
        <Badge tone={open ? "good" : "neutral"}>{open ? "Open" : "Closed"}</Badge>
      </div>
      {!open && missing.length > 0 && <p className="text-sm text-amber-800">Before you open it: {missing.join(", then ")}.</p>}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 max-w-full truncate rounded-lg bg-sage-100 px-3 py-2 text-xs">{link}</code>
          <button type="button" className={secondary} onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}</button>
          <a className={secondary} href={bookPath(business.slug)} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Open page</a>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="button" disabled={busy || (!open && missing.length > 0)} className={open ? secondary : primary}
        onClick={() => save(supabase.from("booking_settings").update({ is_open: !open, updated_at: new Date().toISOString() }).eq("business_id", business.id))}>
        {open ? "Close online booking" : "Open online booking"}
      </button>
    </section>
  );
}

function Reminders({ businessId, on, onSaved }) {
  const { busy, error, save } = useSave(onSaved);
  return (
    <section className={box}>
      <h2 className="font-semibold">Evening reminder</h2>
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={on} disabled={busy}
          onChange={() => save(supabase.from("booking_settings").update({ evening_alert: !on }).eq("business_id", businessId))} />
        <span className="text-sm text-slate-600">
          After 6 pm, alert our team about tomorrow&apos;s confirmed bookings, so you can remind each customer on WhatsApp with one tap.
          Only devices with alerts turned on (on the Bookings page) get it. Customers get nothing until you send it.
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

const EMPTY = { name: "", minutes: "30", price: "", description: "" };

function Services({ businessId, services, onSaved }) {
  const { busy, error, setError, save } = useSave(onSaved);
  const [editing, setEditing] = useState(/** @type {null | "new" | string} */ (null));
  const [form, setForm] = useState(EMPTY);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const start = (s) => {
    setError("");
    setForm(s ? { name: s.name, minutes: String(s.minutes), price: s.price === null ? "" : String(s.price), description: s.description } : EMPTY);
    setEditing(s ? s.id : "new");
  };

  async function submit(e) {
    e.preventDefault();
    const checked = checkService(form);
    if ("error" in checked) return setError(checked.error);
    const table = supabase.from("booking_services");
    const last = Math.max(0, ...services.map((s) => s.sort_order));
    const ok = await save(editing === "new" ? table.insert({ business_id: businessId, sort_order: last + 1, ...checked.row }) : table.update(checked.row).eq("id", editing));
    if (ok) setEditing(null);
  }

  return (
    <section className={box}>
      <div>
        <h2 className="font-semibold">Services</h2>
        <p className="text-sm text-slate-600">What customers can book, how long it takes and what it costs.</p>
      </div>
      {services.length > 0 && (
        <ul className="divide-y divide-sage-200">
          {services.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium">{s.name} {!s.is_active && <Badge>Hidden</Badge>}</p>
                <p className="text-sm text-slate-600">{duration(s.minutes)} · {servicePrice(s.price)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} onClick={() => start(s)} aria-label={"Edit " + s.name}>Edit</button>
                <button type="button" disabled={busy} className={secondary} aria-label={(s.is_active ? "Hide " : "Show ") + s.name}
                  onClick={() => save(supabase.from("booking_services").update({ is_active: !s.is_active }).eq("id", s.id))}>{s.is_active ? "Hide" : "Show"}</button>
                <button type="button" disabled={busy} className={secondary} aria-label={"Delete " + s.name}
                  onClick={() => window.confirm(`Delete "${s.name}"? Bookings already made for it stay.`) && save(supabase.from("booking_services").delete().eq("id", s.id))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <form onSubmit={submit} noValidate className="space-y-4 rounded-xl bg-sage-100 p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Service">{(p) => <input {...p} maxLength={80} placeholder="Haircut" className={fieldClass} value={form.name} onChange={set("name")} />}</Field>
            <Field label="Minutes" hint="Include cleaning-up time">{(p) => <input {...p} type="number" min={10} max={480} step={5} className={fieldClass} value={form.minutes} onChange={set("minutes")} />}</Field>
            <Field label="Price in Rs." hint="Empty shows “Ask for price”">{(p) => <input {...p} inputMode="decimal" maxLength={12} className={fieldClass} value={form.price} onChange={set("price")} />}</Field>
          </div>
          <Field label="Description (optional)">{(p) => <input {...p} maxLength={200} className={fieldClass} value={form.description} onChange={set("description")} />}</Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={primary}>Save service</button>
            <button type="button" className={secondary} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      ) : (
        <button type="button" className={secondary} onClick={() => start(null)}><Plus className="h-4 w-4" /> Add a service</button>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function Hours({ businessId, settings, onSaved }) {
  const { busy, error, setError, save } = useSave(onSaved);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState(() => ({
    hours: settings?.hours ?? suggestedHours(),
    slot_minutes: settings?.slot_minutes ?? 30,
    notice_hours: settings?.notice_hours ?? 2,
    days_ahead: settings?.days_ahead ?? 30,
    intro: settings?.intro ?? "",
  }));
  const change = (patch) => {
    setSaved(false);
    setForm((f) => ({ ...f, ...patch }));
  };
  const setDay = (i, value) => change({ hours: form.hours.map((h, n) => (n === i ? value : h)) });

  async function submit(e) {
    e.preventDefault();
    const problem = hoursProblem(form.hours);
    if (problem) return setError(problem);
    const row = { ...form, intro: form.intro.trim() };
    const table = supabase.from("booking_settings");
    setSaved(await save(settings ? table.update({ ...row, updated_at: new Date().toISOString() }).eq("business_id", businessId) : table.insert({ business_id: businessId, ...row })));
  }
  const choice = (label, key, options) => (
    <Field label={label}>{(p) => (
      <select {...p} className={fieldClass} value={form[key]} onChange={(e) => change({ [key]: Number(e.target.value) })}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    )}</Field>
  );

  return (
    <form onSubmit={submit} noValidate className={box}>
      <div>
        <h2 className="font-semibold">Opening hours</h2>
        <p className="text-sm text-slate-600">Customers can only choose times when the whole service fits inside these hours.{!settings && " These are suggestions: check them, then save."}</p>
      </div>
      <ul className="space-y-2">
        {WEEKDAYS.map((name, i) => {
          const h = form.hours[i];
          return (
            <li key={name} className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex min-h-11 w-32 items-center gap-2.5 text-sm font-medium">
                <input type="checkbox" className="h-5 w-5" checked={h !== null} onChange={(e) => setDay(i, e.target.checked ? { open: "10:00", close: "19:00" } : null)} /> {name}
              </label>
              {h ? (
                <span className="flex items-center gap-2 text-sm">
                  <input type="time" aria-label={name + " opens"} className={fieldClass + " !w-auto"} value={h.open} onChange={(e) => setDay(i, { ...h, open: e.target.value })} />
                  to
                  <input type="time" aria-label={name + " closes"} className={fieldClass + " !w-auto"} value={h.close} onChange={(e) => setDay(i, { ...h, close: e.target.value })} />
                </span>
              ) : <span className="text-sm text-slate-500">Closed</span>}
            </li>
          );
        })}
      </ul>
      <div className="grid gap-4 sm:grid-cols-3">
        {choice("Offer a start time every", "slot_minutes", [[15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"]])}
        {choice("Customers must ask at least", "notice_hours", [[0, "any time before"], [1, "1 hour before"], [2, "2 hours before"], [4, "4 hours before"], [24, "1 day before"], [48, "2 days before"]])}
        {choice("And at most", "days_ahead", [[7, "7 days ahead"], [14, "14 days ahead"], [30, "30 days ahead"], [60, "60 days ahead"], [90, "90 days ahead"]])}
      </div>
      <Field label="Message on the booking page (optional)">{(p) => <textarea {...p} rows={2} maxLength={400} className={fieldClass} value={form.intro} onChange={(e) => change({ intro: e.target.value })} />}</Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className={primary}>Save opening hours</button>
        {saved && <span role="status" className="text-sm text-green-800">Saved</span>}
      </div>
    </form>
  );
}

function Staff({ businessId, staff, onSaved }) {
  const { busy, error, save } = useSave(onSaved);
  const [people, setPeople] = useState(/** @type {any[] | null} */ (null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    supabase.from("people").select("id, full_name, position").eq("business_id", businessId).eq("kind", "staff").eq("active", true).order("full_name")
      .then(({ data, error: e }) => {
        if (cancelled) return;
        setFailed(Boolean(e));
        setPeople(data ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  return (
    <section className={box}>
      <div>
        <h2 className="font-semibold">Who takes bookings</h2>
        <p className="text-sm text-slate-600">
          Each person here can take one customer at a time, and customers see only the name you write here. {staff.length === 0 && "With nobody chosen, your salon takes one booking at a time."}
        </p>
      </div>
      {people === null && <p className="text-sm text-slate-500">Loading...</p>}
      {failed && <p role="alert" className="text-sm text-red-600">Could not load your staff. Please reload the page.</p>}
      {people?.length === 0 && !failed && <p className="text-sm text-slate-600">Add your staff on the <Link to="/people" className="font-medium underline">People page</Link> first. Add yourself too, if you take customers.</p>}
      <ul className="space-y-2">
        {people?.map((p) => (
          <StaffRow key={p.id} person={p} listed={staff.find((s) => s.person_id === p.id)} busy={busy}
            onAdd={(name) => save(supabase.from("booking_staff").insert({ person_id: p.id, business_id: businessId, public_name: name }))}
            onRename={(name) => save(supabase.from("booking_staff").update({ public_name: name }).eq("person_id", p.id))}
            onRemove={() => save(supabase.from("booking_staff").delete().eq("person_id", p.id))} />
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function StaffRow({ person, listed, busy, onAdd, onRename, onRemove }) {
  const first = person.full_name.trim().split(/\s+/)[0].slice(0, 40);
  const [name, setName] = useState(listed?.public_name ?? first);
  const clean = name.trim();
  return (
    <li className="flex flex-wrap items-center gap-3">
      <label className="flex min-h-11 min-w-48 flex-1 items-center gap-2.5 text-sm">
        <input type="checkbox" className="h-5 w-5" disabled={busy} checked={Boolean(listed)} onChange={(e) => (e.target.checked ? onAdd(clean || first) : onRemove())} />
        <span><span className="font-medium">{person.full_name}</span>{person.position && <span className="text-slate-500"> · {person.position}</span>}</span>
      </label>
      {listed && (
        <span className="flex items-center gap-2">
          <input aria-label={`Name customers see for ${person.full_name}`} maxLength={40} className={fieldClass + " !w-40"} value={name} onChange={(e) => setName(e.target.value)} />
          {clean && clean !== listed.public_name && <button type="button" disabled={busy} className={secondary} onClick={() => onRename(clean)}>Save</button>}
        </span>
      )}
    </li>
  );
}

function ClosedDays({ businessId, days, onSaved }) {
  const { busy, error, save } = useSave(onSaved);
  const [day, setDay] = useState("");
  return (
    <section className={box}>
      <div>
        <h2 className="font-semibold">Closed days</h2>
        <p className="text-sm text-slate-600">Festivals and holidays when nobody can book. Bookings you already have on that day stay, so call those customers.</p>
      </div>
      {days.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {days.map((d) => (
            <li key={d}>
              <button type="button" disabled={busy} className={secondary} aria-label={`Open again on ${shortDay(d)}`}
                onClick={() => save(supabase.from("booking_closed_days").delete().eq("business_id", businessId).eq("day", d))}>{shortDay(d)} <Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
        e.preventDefault();
        if (days.includes(day) || (await save(supabase.from("booking_closed_days").insert({ business_id: businessId, day })))) setDay("");
      }}>
        <Field label="Day">{(p) => <input {...p} type="date" min={nepalDay()} required className={fieldClass} value={day} onChange={(e) => setDay(e.target.value)} />}</Field>
        <button type="submit" disabled={busy || !day} className={secondary}><Plus className="h-4 w-4" /> Add closed day</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
