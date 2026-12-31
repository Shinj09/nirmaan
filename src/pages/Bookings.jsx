import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { unlessSame } from "../lib/same.js";
import { useShell } from "../contexts/ShellContext.js";
import { Check, ChevronLeft, ChevronRight, MessageCircle, Phone, Plus, Trash2, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { phoneLinks } from "../lib/admissions.js";
import { formatBS } from "../lib/bsDate.js";
import {
  BOOKING_STATUS, addDays, bookingError, checkBooking, clock, dayBounds, duration, nepalDay, nepalTime, reminderMessage, replyMessage, servicePrice, shortDay,
} from "../lib/booking.js";
import AlertsCard from "../components/app/AlertsCard.jsx";
import BookingSetup from "../components/booking/BookingSetup.jsx";
import { Badge, Field, fieldClass } from "../components/ui/Card.jsx";

// /bookings: a salon's requests from the website, each day's bookings, and (owner and admins) the booking setup.
// The whole team can answer and add bookings. Changes go through answer_booking() and add_booking() (migration 0024),
// which refuse double bookings.

const primary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60";
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-sage-300 hover:bg-sage-100 disabled:opacity-60";
const recount = () => window.dispatchEvent(new Event("nirmaan:recount"));

export default function Bookings() {
  const { business, role, ready } = useShell();
  const allowed = Boolean(business && hasModule(business, "service.bookings"));
  const isAdmin = role === "owner" || role === "admin";
  const [params, setParams] = useSearchParams();
  const setupOpen = params.get("view") === "setup" && isAdmin;
  // The evening alert opens /bookings?day=YYYY-MM-DD, tomorrow's list.
  const [day, setDay] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(params.get("day") ?? "") && !Number.isNaN(Date.parse(params.get("day") ?? "")) ? params.get("day") ?? "" : nepalDay()));
  const [setup, setSetup] = useState(/** @type {any} */ (null));
  const [requests, setRequests] = useState(/** @type {any[]} */ ([]));
  const [bookings, setBookings] = useState(/** @type {any[] | null} */ (null));
  const [adding, setAdding] = useState(false);
  // The booking just answered: nothing is sent to the customer by itself, so the page offers the message to send.
  const [answered, setAnswered] = useState(/** @type {any} */ (null));
  const [error, setError] = useState("");

  const loadSetup = useCallback(async () => {
    if (!allowed) return;
    const [s, v, p, c] = await Promise.all([
      supabase.from("booking_settings").select("is_open, hours, slot_minutes, notice_hours, days_ahead, intro, evening_alert").eq("business_id", business.id).maybeSingle(),
      supabase.from("booking_services").select("id, name, minutes, price, description, is_active, sort_order").eq("business_id", business.id).order("sort_order").order("created_at"),
      supabase.from("booking_staff").select("person_id, public_name").eq("business_id", business.id).order("public_name"),
      supabase.from("booking_closed_days").select("day").eq("business_id", business.id).gte("day", nepalDay()).order("day"),
    ]);
    const failed = s.error || v.error || p.error || c.error;
    if (failed) return setError(bookingError(failed, "Could not load booking. Please reload the page."));
    setSetup({ settings: s.data, services: v.data, staff: p.data, closedDays: c.data.map((x) => x.day) });
  }, [allowed, business]);

  const loadBookings = useCallback(async () => {
    if (!allowed) return;
    const { from, to } = dayBounds(day);
    const [r, b] = await Promise.all([
      supabase.from("bookings").select("*").eq("business_id", business.id).eq("status", "new").order("starts_at").limit(200),
      supabase.from("bookings").select("*").eq("business_id", business.id).neq("status", "new").gte("starts_at", from).lt("starts_at", to).order("starts_at"),
    ]);
    const failed = r.error || b.error;
    if (failed) return setError(bookingError(failed, "Could not load bookings. Check your connection."));
    setError("");
    setRequests(unlessSame(r.data));
    setBookings(unlessSame(b.data));
  }, [allowed, business, day]);

  useEffect(() => {
    loadSetup();
  }, [loadSetup]);
  useEffect(() => {
    loadBookings();
    const timer = setInterval(loadBookings, 30000);
    return () => clearInterval(timer);
  }, [loadBookings]);

  if (!ready) return <p className="p-6 text-sm text-slate-500">Loading...</p>;
  if (!allowed) return <div className="mx-auto max-w-3xl p-6"><p className="glass rounded-2xl p-8 text-center text-sm text-slate-600">Booking is for beauty salons.</p></div>;

  const changed = (b = null) => {
    setAnswered(b?.phone && ["confirmed", "declined", "cancelled"].includes(b.status) ? b : null);
    const next = b ? nepalDay(b.starts_at) : day;
    if (next !== day) setDay(next); // loads that day, and the requests again
    else loadBookings();
    recount();
  };
  const people = setup?.staff ?? [];
  const nameOf = (id) => people.find((p) => p.person_id === id)?.public_name ?? "";
  const today = nepalDay();
  const live = bookings?.filter((b) => b.status !== "declined" && b.status !== "cancelled").length ?? 0;
  // Today and tomorrow: confirmed bookings still to come, with a phone number, are worth a reminder.
  const toRemind = day === today || day === addDays(today, 1)
    ? (bookings ?? []).filter((b) => b.status === "confirmed" && b.phone && new Date(b.starts_at) > new Date()) : [];
  const reminded = toRemind.filter((b) => b.reminded_at).length;
  const card = (b) => <BookingCard key={b.id} booking={b} salon={business.name} people={people} who={nameOf(b.person_id)} isAdmin={isAdmin} remind={toRemind.includes(b)} onReload={loadBookings} onChanged={changed} />;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 pb-28">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Bookings</h1>
          <p className="text-sm text-slate-600">Customers ask for a time on your website. You confirm it. All times are Nepal time.</p>
        </div>
        {isAdmin && (
          <button type="button" className={secondary} onClick={() => setParams(setupOpen ? {} : { view: "setup" })}>
            {setupOpen ? "Back to bookings" : "Booking setup"}
          </button>
        )}
      </header>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {setupOpen ? (
        setup && <BookingSetup business={business} setup={setup} onSaved={loadSetup} />
      ) : (
        <>
          {setup && !setup.settings?.is_open && (
            <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
              <p className="text-sm text-slate-700">Online booking is closed, so customers cannot ask for a time yet.</p>
              {isAdmin && <Link to="/bookings?view=setup" className={primary}>Set it up</Link>}
            </div>
          )}
          <AlertsCard businessId={business.id} />

          <section className="space-y-3" aria-labelledby="booking-requests">
            <h2 id="booking-requests" className="font-semibold">Waiting for your answer {requests.length > 0 && `(${requests.length})`}</h2>
            {answered && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-green-100 p-4 text-sm text-green-800">
                <p><strong>{BOOKING_STATUS[answered.status].name}: {answered.customer_name}.</strong> NIRMAAN does not message customers for you, so tell them now.</p>
                <a className={primary} target="_blank" rel="noopener noreferrer" href={phoneLinks(answered.phone)?.whatsapp + "?text=" + encodeURIComponent(replyMessage(answered, business.name))}>
                  <MessageCircle className="h-4 w-4" /> Tell them on WhatsApp
                </a>
              </div>
            )}
            {requests.length === 0 ? <p className="glass rounded-2xl p-5 text-sm text-slate-600">No requests are waiting.</p> : <ul className="space-y-3">{requests.map(card)}</ul>}
          </section>

          <section className="space-y-3" aria-labelledby="booking-day">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="booking-day" className="font-semibold">
                {day === today ? "Today" : shortDay(day)} <span className="text-sm font-normal text-slate-500">{formatBS(day)}{bookings && ` · ${live} ${live === 1 ? "booking" : "bookings"}`}</span>
              </h2>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Day before" className={secondary + " !px-3"} onClick={() => setDay(addDays(day, -1))}><ChevronLeft className="h-4 w-4" /></button>
                <input type="date" aria-label="Day" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className={fieldClass + " !w-auto"} />
                <button type="button" aria-label="Day after" className={secondary + " !px-3"} onClick={() => setDay(addDays(day, 1))}><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
            {setup?.settings && setup.services.length > 0 && !adding && (
              <button type="button" className={secondary} onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add a phone or walk-in booking</button>
            )}
            {adding && (
              <AddBooking businessId={business.id} setup={setup} day={day < today ? today : day} onClose={() => setAdding(false)}
                onAdded={(d) => { setAdding(false); if (d === day) changed(); else setDay(d); setAnswered(null); }} />
            )}
            {toRemind.length > 0 && (
              <p role="status" className="rounded-2xl bg-amber-100 p-4 text-sm text-amber-800">
                <strong>{reminded} of {toRemind.length} reminded.</strong> Tap &quot;Remind on WhatsApp&quot; on each booking, then press send in WhatsApp.
              </p>
            )}
            {bookings === null && !error && <p className="text-sm text-slate-500">Loading...</p>}
            {bookings?.length === 0 && <p className="glass rounded-2xl p-5 text-sm text-slate-600">No bookings on this day.</p>}
            {bookings?.length > 0 && <ul className="space-y-3">{bookings.map(card)}</ul>}
          </section>
        </>
      )}
    </div>
  );
}

function BookingCard({ booking: b, salon, people, who, isAdmin, remind, onReload, onChanged }) {
  const day = nepalDay(b.starts_at);
  const time = nepalTime(b.starts_at);
  const [moving, setMoving] = useState(false);
  const [move, setMove] = useState({ day, time, person: b.person_id ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = new Date(b.starts_at) <= new Date();
  const contact = b.phone ? phoneLinks(b.phone) : null;
  const status = BOOKING_STATUS[b.status];

  async function run(call, result = null) {
    setBusy(true);
    setError("");
    const { error: failed } = await call;
    setBusy(false);
    if (failed) return setError(bookingError(failed));
    setMoving(false);
    onChanged(result);
  }
  const answer = (next, extra = {}) => run(
    supabase.rpc("answer_booking", { p_id: b.id, p_status: next, ...extra }),
    { ...b, status: next, starts_at: extra.p_day ? `${extra.p_day}T${extra.p_time}:00+05:45` : b.starts_at },
  );

  return (
    <li className="glass-card space-y-3 rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold tabular-nums">{shortDay(day)}, {clock(time)} – {clock(nepalTime(b.ends_at))}</p>
          <p className="text-sm text-slate-700">{b.service_name} · {servicePrice(b.price)}{who && ` · with ${who}`}</p>
          <p className="text-sm text-slate-600">{b.customer_name} <span className="text-xs text-slate-500">· no. {b.booking_no}{b.source === "team" && " · added by your team"}</span></p>
        </div>
        <span className="flex flex-wrap gap-1.5">{remind && b.reminded_at && <Badge tone="info">Reminded</Badge>}<Badge tone={status.tone}>{status.name}</Badge></span>
      </div>
      {b.note && <p className="whitespace-pre-line text-sm text-slate-800">{b.note}</p>}
      {b.status === "new" && started && <p className="text-sm text-amber-800">This time has passed. Move it to a new time, or decline it.</p>}

      {moving && (
        <form className="grid gap-3 rounded-xl bg-sage-100 p-4 sm:grid-cols-3" onSubmit={(e) => {
          e.preventDefault();
          answer("confirmed", { p_day: move.day, p_time: move.time, p_person: move.person || null });
        }}>
          <Field label="Day">{(p) => <input {...p} type="date" required min={nepalDay()} className={fieldClass} value={move.day} onChange={(e) => setMove({ ...move, day: e.target.value })} />}</Field>
          <Field label="Time">{(p) => <input {...p} type="time" required className={fieldClass} value={move.time} onChange={(e) => setMove({ ...move, time: e.target.value })} />}</Field>
          {people.length > 0 && (
            <Field label="With">{(p) => (
              <select {...p} className={fieldClass} value={move.person} onChange={(e) => setMove({ ...move, person: e.target.value })}>
                {!people.some((x) => x.person_id === move.person) && <option value={move.person}>No change</option>}
                {people.map((x) => <option key={x.person_id} value={x.person_id}>{x.public_name}</option>)}
              </select>
            )}</Field>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <button type="submit" disabled={busy} className={primary}>Save and confirm</button>
            <button type="button" className={secondary} onClick={() => setMoving(false)}>Cancel</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {b.status === "new" && !started && <button type="button" disabled={busy} className={primary} onClick={() => answer("confirmed")}><Check className="h-4 w-4" /> Confirm</button>}
        {(b.status === "new" || (b.status === "confirmed" && !started)) && !moving && <button type="button" disabled={busy} className={secondary} onClick={() => setMoving(true)}>Change time</button>}
        {b.status === "new" && <button type="button" disabled={busy} className={secondary} onClick={() => answer("declined")}><X className="h-4 w-4" /> Decline</button>}
        {b.status === "confirmed" && !started && <button type="button" disabled={busy} className={secondary} onClick={() => answer("cancelled")}><X className="h-4 w-4" /> Cancel booking</button>}
        {b.status === "confirmed" && started && (
          <>
            <button type="button" disabled={busy} className={primary} onClick={() => answer("done")}><Check className="h-4 w-4" /> Done</button>
            <button type="button" disabled={busy} className={secondary} onClick={() => answer("no_show")}>Did not come</button>
          </>
        )}
        {["declined", "cancelled", "no_show"].includes(b.status) && <button type="button" disabled={busy} className={secondary} onClick={() => answer("confirmed")}>Confirm after all</button>}
        {contact && (
          <>
            <a className={secondary} href={contact.tel}><Phone className="h-4 w-4" /> {b.phone}</a>
            {remind && (
              <a className={b.reminded_at ? secondary : primary} target="_blank" rel="noopener noreferrer" href={contact.whatsapp + "?text=" + encodeURIComponent(reminderMessage(b, salon))}
                onClick={() => supabase.rpc("mark_booking_reminded", { p_id: b.id }).then(onReload)}>
                <MessageCircle className="h-4 w-4" /> {b.reminded_at ? "Remind again" : "Remind on WhatsApp"}
              </a>
            )}
            {b.status !== "done" && b.status !== "no_show" && !remind && (
              <a className={secondary} target="_blank" rel="noopener noreferrer" href={contact.whatsapp + "?text=" + encodeURIComponent(replyMessage(b, salon))}>
                <MessageCircle className="h-4 w-4" /> {b.status === "new" ? "WhatsApp" : "Tell them on WhatsApp"}
              </a>
            )}
          </>
        )}
        {isAdmin && b.status !== "new" && b.status !== "confirmed" && (
          <button type="button" disabled={busy} aria-label={`Delete booking no. ${b.booking_no}`} className={secondary}
            onClick={() => window.confirm("Delete this booking and the customer's details? This cannot be undone.") && run(supabase.from("bookings").delete().eq("id", b.id))}>
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        )}
      </div>
    </li>
  );
}

function AddBooking({ businessId, setup, day, onClose, onAdded }) {
  const [form, setForm] = useState({ service_id: "", person_id: "", day, time: "", name: "", phone: "", note: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    const checked = checkBooking(form, { phoneNeeded: false });
    if (!checked.ok) return setError(checked.error);
    setBusy(true);
    setError("");
    const { error: failed } = await supabase.rpc("add_booking", { p_business_id: businessId, p_form: checked.value });
    setBusy(false);
    if (failed) return setError(bookingError(failed));
    onAdded(form.day);
  }

  return (
    <form onSubmit={save} noValidate className="glass space-y-4 rounded-2xl p-5">
      <h3 className="font-semibold">Add a phone or walk-in booking</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Service">{(p) => (
          <select {...p} className={fieldClass} value={form.service_id} onChange={set("service_id")}>
            <option value="">Choose a service</option>
            {setup.services.map((s) => <option key={s.id} value={s.id}>{s.name} ({duration(s.minutes)})</option>)}
          </select>
        )}</Field>
        {setup.staff.length > 0 && (
          <Field label="With">{(p) => (
            <select {...p} className={fieldClass} value={form.person_id} onChange={set("person_id")}>
              <option value="">Anyone who is free</option>
              {setup.staff.map((s) => <option key={s.person_id} value={s.person_id}>{s.public_name}</option>)}
            </select>
          )}</Field>
        )}
        <Field label="Day">{(p) => <input {...p} type="date" min={nepalDay()} className={fieldClass} value={form.day} onChange={set("day")} />}</Field>
        <Field label="Time">{(p) => <input {...p} type="time" className={fieldClass} value={form.time} onChange={set("time")} />}</Field>
        <Field label="Customer's name">{(p) => <input {...p} maxLength={100} className={fieldClass} value={form.name} onChange={set("name")} />}</Field>
        <Field label="Phone (optional)">{(p) => <input {...p} inputMode="tel" maxLength={20} className={fieldClass} value={form.phone} onChange={set("phone")} />}</Field>
      </div>
      <Field label="Note (optional)">{(p) => <input {...p} maxLength={300} className={fieldClass} value={form.note} onChange={set("note")} />}</Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={primary}>{busy ? "Saving..." : "Add booking"}</button>
        <button type="button" className={secondary} onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
