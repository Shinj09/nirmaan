import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { localDay } from "../lib/people.js";
import { classLabel } from "../lib/school.js";
import { useSchool } from "../lib/useSchool.js";
import { BS_MONTHS, BS_MONTHS_NE, bsMonthDays, formatBS, formatBoth, nepaliDigits, shiftBSMonth, toBS } from "../lib/bsDate.js";
import { EVENT_KINDS, cleanEvent, eventsOn } from "../lib/notices.js";
import { Field, fieldClass } from "../components/ui/Card.jsx";

// The school year in Bikram Sambat: holidays, exams and events. Owners and admins add them;
// everyone on the team sees them. Dates are stored as AD dates and shown in BS with AD alongside.

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const kindOf = (id) => EVENT_KINDS.find((k) => k.id === id) ?? EVENT_KINDS[2];
const adDay = (iso) => Number(iso.slice(8, 10));

function EventForm({ business, classes, day, onSaved, onClose }) {
  const [form, setForm] = useState({ kind: "holiday", title: "", starts_on: day, ends_on: day, class_id: "", notes: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === "starts_on" && f.ends_on < e.target.value ? { ends_on: e.target.value } : {}) }));

  async function save(e) {
    e.preventDefault();
    const checked = cleanEvent(form);
    if (checked.error) return setError(checked.error);
    setBusy(true);
    const { error: err } = await supabase.from("school_events").insert({ ...checked.value, business_id: business.id });
    setBusy(false);
    if (err) return setError(err.code === "42501" ? "Only the owner or an admin can add to the calendar." : "Not saved: " + err.message);
    onSaved();
  }

  return (
    <motion.form initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} onSubmit={save} className="glass space-y-4 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Add to the calendar</h2>
        <button type="button" onClick={onClose} aria-label="Close form" className="grid h-11 w-11 place-items-center rounded-full text-slate-500 hover:bg-black/5"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          {(p) => <select {...p} value={form.kind} onChange={set("kind")} className={fieldClass}>{EVENT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>}
        </Field>
        <Field label="Name">
          {(p) => <input {...p} value={form.title} onChange={set("title")} maxLength={120} placeholder="e.g. Dashain holiday" className={fieldClass} required />}
        </Field>
        <Field label="From" hint={formatBS(form.starts_on) && formatBS(form.starts_on) + " BS"}>
          {(p) => <input {...p} type="date" value={form.starts_on} onChange={set("starts_on")} className={fieldClass} required />}
        </Field>
        <Field label="To" hint={formatBS(form.ends_on) && formatBS(form.ends_on) + " BS"}>
          {(p) => <input {...p} type="date" min={form.starts_on} value={form.ends_on} onChange={set("ends_on")} className={fieldClass} />}
        </Field>
        <Field label="For">
          {(p) => (
            <select {...p} value={form.class_id} onChange={set("class_id")} className={fieldClass}>
              <option value="">The whole school</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Notes (optional)">
          {(p) => <input {...p} value={form.notes} onChange={set("notes")} maxLength={500} className={fieldClass} />}
        </Field>
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="min-h-11 rounded-full bg-forest-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : "Add"}</button>
        <button type="button" onClick={onClose} className="min-h-11 rounded-full px-4 py-2 text-sm text-slate-600 hover:bg-sage-100">Cancel</button>
      </div>
    </motion.form>
  );
}

export default function SchoolCalendar() {
  const { business, role } = useOutletContext();
  const isAdmin = role === "owner" || role === "admin";
  const school = useSchool(business);
  const today = localDay();
  const todayBS = toBS(today);
  const [month, setMonth] = useState(() => (todayBS ? { year: todayBS.year, month: todayBS.month } : null));
  const [selected, setSelected] = useState(today);
  const [events, setEvents] = useState([]);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");

  const days = useMemo(() => (month ? bsMonthDays(month.year, month.month) : null), [month]);
  const first = days?.[0]?.iso;
  const last = days?.[days.length - 1]?.iso;

  const load = useCallback(async () => {
    if (!business || !first) return;
    const { data, error } = await supabase.from("school_events").select("id, kind, title, starts_on, ends_on, class_id, notes")
      .eq("business_id", business.id).lte("starts_on", last).gte("ends_on", first).order("starts_on").limit(500);
    if (error) setMessage("Could not load the calendar: " + error.message);
    else setEvents(data);
  }, [business, first, last]);
  useEffect(() => {
    load();
  }, [load]);

  const classById = useMemo(() => new Map(school.classes.map((c) => [c.id, c])), [school.classes]);
  const go = (step) => {
    const next = shiftBSMonth(month.year, month.month, step);
    if (bsMonthDays(next.year, next.month)) setMonth(next);
  };

  async function remove(ev) {
    if (!window.confirm(`Remove "${ev.title}" from the calendar?`)) return;
    const { error } = await supabase.from("school_events").delete().eq("id", ev.id).eq("business_id", business.id);
    if (error) return setMessage("Not removed: " + error.message);
    load();
  }

  if (business && !hasModule(business, "school.notices")) {
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">The school calendar is for schools.</div></div>;
  }
  if (!month || !days) {
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">The Bikram Sambat calendar in this app covers years up to 2090 BS.</div></div>;
  }
  const blanks = days[0].weekday;
  const dayEvents = eventsOn(events, selected);

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 pb-28">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">School calendar</h1>
          <p className="text-sm text-slate-600">Holidays, exams and events in Bikram Sambat, with English dates alongside.</p>
        </div>
        {isAdmin && (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> Add holiday, exam or event
          </button>
        )}
      </header>

      <AnimatePresence>
        {adding && <EventForm business={business} classes={school.classes} day={selected} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      </AnimatePresence>
      {message && <p className="text-sm text-red-600" role="alert">{message}</p>}

      <section className="glass-card rounded-2xl p-4" aria-label="Month">
        <div className="mb-3 flex items-center gap-2">
          <button type="button" onClick={() => go(-1)} aria-label="Previous month" className="grid h-11 w-11 place-items-center rounded-full hover:bg-black/5"><ChevronLeft className="h-5 w-5" /></button>
          <h2 className="flex-1 text-center">
            <span className="block text-lg font-semibold">{BS_MONTHS[month.month - 1]} {month.year}</span>
            <span className="block text-xs text-slate-500">{BS_MONTHS_NE[month.month - 1]} {nepaliDigits(month.year)} · {formatBoth(first).replace(/^.*\((.*)\)$/, "$1")} to {formatBoth(last).replace(/^.*\((.*)\)$/, "$1")}</span>
          </h2>
          <button type="button" onClick={() => go(1)} aria-label="Next month" className="grid h-11 w-11 place-items-center rounded-full hover:bg-black/5"><ChevronRight className="h-5 w-5" /></button>
        </div>
        {todayBS && (todayBS.year !== month.year || todayBS.month !== month.month) && (
          <div className="mb-2 text-center">
            <button type="button" onClick={() => { setMonth({ year: todayBS.year, month: todayBS.month }); setSelected(today); }} className="min-h-11 rounded-full px-4 text-sm font-semibold text-forest-800 hover:bg-sage-100">Back to today</button>
          </div>
        )}
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500" aria-hidden="true">
          {WEEKDAYS.map((w, i) => <div key={w} className={i === 6 ? "text-rose-600" : ""}>{w}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: blanks }, (_, i) => <div key={"b" + i} />)}
          {days.map((d) => {
            const evs = eventsOn(events, d.iso);
            const holiday = evs.some((e) => e.kind === "holiday" && !e.class_id);
            const isToday = d.iso === today;
            const isSel = d.iso === selected;
            return (
              <button key={d.iso} type="button" onClick={() => setSelected(d.iso)} aria-pressed={isSel}
                aria-label={formatBoth(d.iso) + (evs.length ? ": " + evs.map((e) => e.title).join(", ") : "") + (isToday ? " (today)" : "")}
                className={"flex min-h-14 flex-col items-center justify-start rounded-xl p-1 text-sm transition " +
                  (isSel ? "bg-forest-900 text-white" : isToday ? "bg-sage-100 ring-2 ring-forest-700" : "hover:bg-white/60") +
                  (!isSel && (holiday || d.weekday === 6) ? " text-rose-600" : "")}>
                <span className="font-semibold">{d.day}</span>
                <span className={"text-[10px] " + (isSel ? "text-white/80" : "text-slate-500")}>{adDay(d.iso)}</span>
                {evs.length > 0 && (
                  <span className="mt-0.5 flex gap-0.5" aria-hidden="true">
                    {evs.slice(0, 3).map((e) => <span key={e.id} className={"h-1.5 w-1.5 rounded-full " + (isSel ? "bg-white" : e.kind === "holiday" ? "bg-rose-500" : e.kind === "exam" ? "bg-amber-500" : "bg-sky-500")} />)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
          <span>Big number: BS day. Small number: English day.</span>
          {EVENT_KINDS.map((k) => <span key={k.id} className={"rounded-full px-2 " + k.style}>{k.name}</span>)}
        </p>
      </section>

      <section className="space-y-2" aria-live="polite">
        <h2 className="text-sm font-semibold text-slate-600">{formatBoth(selected)}</h2>
        {dayEvents.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing on this day.{isAdmin ? " Use the button above to add a holiday, exam or event." : ""}</p>
        ) : (
          <EventList events={dayEvents} classById={classById} isAdmin={isAdmin} onRemove={remove} />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-600">All of {BS_MONTHS[month.month - 1]}</h2>
        {events.length === 0 ? <p className="text-sm text-slate-500">Nothing added for this month yet.</p> : <EventList events={events} classById={classById} isAdmin={isAdmin} onRemove={remove} />}
      </section>
    </div>
  );
}

function EventList({ events, classById, isAdmin, onRemove }) {
  return (
    <ul className="glass divide-y divide-black/5 overflow-hidden rounded-2xl">
      {events.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className={"rounded-full px-2.5 py-0.5 text-xs font-semibold " + kindOf(e.kind).style}>{kindOf(e.kind).name}</span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{e.title}</p>
            <p className="text-xs text-slate-500">
              {formatBoth(e.starts_on)}{e.ends_on !== e.starts_on ? " to " + formatBoth(e.ends_on) : ""}
              {" · "}{e.class_id ? (classById.get(e.class_id) ? classLabel(classById.get(e.class_id)) : "One class") : "Whole school"}
              {e.notes ? " · " + e.notes : ""}
            </p>
          </div>
          {isAdmin && (
            <button type="button" onClick={() => onRemove(e)} aria-label={"Remove " + e.title} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
          )}
        </li>
      ))}
    </ul>
  );
}
