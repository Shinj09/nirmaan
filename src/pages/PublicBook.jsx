import PageLoading from "../components/common/PageLoading.jsx";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, MapPin, Phone } from "lucide-react";
import { publicFunction, publicRpc } from "../lib/publicApi.js";
import { formatBS } from "../lib/bsDate.js";
import { checkBooking, clock, duration, openDays, servicePrice, shortDay } from "../lib/booking.js";
import { safeImage } from "../components/builder/siteLook.js";

// /s/:slug/book: a salon's online booking page. Visitors never log in. They choose a service, a person, a day and a
// free time, and send a request; the salon confirms it. request_booking() (migration 0024) checks everything again.

const field = "w-full min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
const HEX = /^#[0-9a-fA-F]{6}$/;
const SENTENCE = /^[A-Z][^<>]{3,160}\.$/;

export default function PublicBook() {
  const { slug } = useParams();
  const [state, setState] = useState(/** @type {{status: string, page?: any, color?: string, logo?: string}} */ ({ status: "loading" }));

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [pageRes, siteRes] = await Promise.all([
        publicRpc("booking_page", { p_slug: slug }),
        publicRpc("get_public_site", { p_slug: slug }),
      ]);
      if (cancelled) return;
      // The website gives the colour and logo when it is published; booking works without it.
      const site = siteRes.data;
      const color = HEX.test(site?.theme?.primaryColor ?? "") ? site.theme.primaryColor : "#1f3d2b";
      const logo = safeImage(site?.brand?.logoUrl);
      if (pageRes.error) return setState({ status: "unavailable", color, logo });
      if (!pageRes.data) return setState({ status: "notfound", color, logo });
      document.title = "Book a time · " + pageRes.data.salon;
      const open = pageRes.data.open && pageRes.data.services.length > 0;
      setState({ status: open ? "open" : "closed", page: pageRes.data, color, logo });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state.status === "loading") return <PageLoading />;
  const salon = state.page?.salon;

  return (
    <div className="light-zone min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4">
          {state.logo && <img src={state.logo} alt="" className="h-10 w-10 rounded-md object-contain" />}
          <div className="min-w-0">
            <p style={{ color: state.color }} className="truncate text-lg font-bold">{salon || "Salon booking"}</p>
            <Link to={`/s/${encodeURIComponent(slug)}`} className="text-xs text-slate-500 underline-offset-2 hover:underline">Back to the salon&apos;s website</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-8">
        {state.status === "notfound" && <Notice text="This salon was not found." />}
        {state.status === "unavailable" && <Notice text="Online booking is not available right now. Please contact the salon." />}
        {state.status === "closed" && <Notice text={`${salon} is not taking online bookings right now. Please contact the salon.`} />}
        {state.status === "open" && <BookForm slug={slug} page={state.page} color={state.color} />}
      </main>
    </div>
  );
}

function Notice({ text }) {
  return <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">{text}</div>;
}

function BookForm({ slug, page, color }) {
  const [form, setForm] = useState({ service_id: "", person_id: "", day: "", time: "", name: "", phone: "", note: "", website: "" });
  const [slots, setSlots] = useState(/** @type {{key: string, times: string[] | null, failed: boolean}} */ ({ key: "", times: null, failed: false }));
  const [round, setRound] = useState(0); // raised to ask for the free times again
  const [error, setError] = useState({ field: "", text: "" });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(/** @type {null | {reference: number | null}} */ (null));
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const days = openDays(page);
  const service = page.services.find((s) => s.id === form.service_id);
  const { service_id, person_id, day } = form;
  const key = service_id && day ? [service_id, person_id, day, round].join("|") : "";

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    publicRpc("booking_slots", { p_slug: slug, p_service: service_id, p_day: day, p_person: person_id || null }).then(({ data, error: failed }) => {
      if (!cancelled) setSlots({ key, times: Array.isArray(data) ? data : [], failed: Boolean(failed) });
    });
    return () => {
      cancelled = true;
    };
  }, [key, slug, service_id, person_id, day]);

  const pick = (patch) => {
    setError({ field: "", text: "" });
    setForm((f) => ({ ...f, time: "", ...patch }));
  };
  const type = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError({ field: "", text: "" });
    // Automatic spam fills the hidden box or sends within a second or two: pretend it worked.
    if (form.website || Date.now() - openedAt.current < 2500) return setDone({ reference: null });
    const checked = checkBooking(form);
    if (!checked.ok) return setError({ field: checked.field, text: checked.error });
    setSending(true);
    const { data, error: failed } = await publicRpc("request_booking", { p_slug: slug, p_form: checked.value });
    setSending(false);
    if (failed) {
      const text = SENTENCE.test(failed.message) && failed.message !== "Network error." ? failed.message : "Sorry, your request could not be sent. Please try again or call the salon.";
      if (/no longer free/.test(text)) {
        setForm((f) => ({ ...f, time: "" }));
        setRound((r) => r + 1);
      }
      return setError({ field: "", text });
    }
    // Ask for the salon's phone alert. The customer does not wait for it, and it cannot fail the request.
    if (typeof data?.id === "string") publicFunction("notify-enquiry", { booking: data.id });
    setDone({ reference: typeof data?.reference === "number" ? data.reference : null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (done) {
    return (
      <div role="status" className="space-y-3 rounded-2xl bg-white p-8 text-center shadow-sm">
        <CheckCircle2 style={{ color }} className="mx-auto h-12 w-12" />
        <h1 className="text-xl font-bold">Request sent</h1>
        {service && form.day && form.time && <p className="font-medium">{service.name}, {shortDay(form.day)} at {clock(form.time)}</p>}
        {done.reference !== null && <p className="text-slate-700">Your booking number is <strong className="tabular-nums">{done.reference}</strong>.</p>}
        <p className="text-sm text-slate-600"><strong>Not confirmed yet.</strong> {page.salon} will contact you on {form.phone.trim()} to confirm the time.</p>
        {page.phone && <a className="inline-flex min-h-11 items-center gap-1.5 text-sm underline" href={"tel:" + page.phone.replace(/[^0-9+]/g, "")}><Phone className="h-4 w-4" aria-hidden="true" /> Call the salon</a>}
      </div>
    );
  }

  const chosen = { backgroundColor: color, borderColor: color, color: "#fff" };
  const tile = "min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium transition hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2";
  const ready = slots.key === key ? slots : null;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">Book a time</h1>
        {page.intro && <p className="whitespace-pre-line text-slate-700">{page.intro}</p>}
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
          {page.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden="true" />{page.location}</span>}
          {page.phone && <a href={"tel:" + page.phone.replace(/[^0-9+]/g, "")} className="inline-flex items-center gap-1.5 underline-offset-2 hover:underline"><Phone className="h-4 w-4" aria-hidden="true" />{page.phone}</a>}
        </div>
      </div>

      <form onSubmit={submit} noValidate className="space-y-7 rounded-2xl bg-white p-5 shadow-sm sm:p-7">
        <fieldset className="min-w-0 space-y-3">
          <legend className="mb-2 font-semibold">1. Service</legend>
          {page.services.map((s) => {
            const on = s.id === form.service_id;
            return (
              <button key={s.id} type="button" aria-pressed={on} onClick={() => pick({ service_id: s.id })}
                style={on ? { borderColor: color, boxShadow: `inset 0 0 0 1px ${color}` } : undefined}
                className="flex min-h-14 w-full items-center justify-between gap-4 rounded-xl border border-slate-300 px-4 py-3 text-left transition hover:border-slate-500">
                <span className="min-w-0">
                  <span className="block font-medium">{s.name}</span>
                  <span className="block text-sm text-slate-600">{duration(s.minutes)}{s.description && " · " + s.description}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold">{servicePrice(s.price)}</span>
              </button>
            );
          })}
        </fieldset>

        {page.people.length > 1 && (
          <fieldset className="min-w-0">
            <legend className="mb-2 font-semibold">2. With</legend>
            <div className="flex flex-wrap gap-2">
              {[{ id: "", name: "Anyone" }, ...page.people].map((p) => (
                <button key={p.id} type="button" aria-pressed={form.person_id === p.id} onClick={() => pick({ person_id: p.id })} style={form.person_id === p.id ? chosen : undefined} className={tile}>{p.name}</button>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="min-w-0 space-y-3">
          <legend className="mb-2 font-semibold">{page.people.length > 1 ? 3 : 2}. Day and time</legend>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Day</span>
            <select className={field} value={form.day} onChange={(e) => pick({ day: e.target.value })}>
              <option value="">Choose a day</option>
              {days.map((d) => <option key={d} value={d}>{shortDay(d)}{d === page.today ? " (today)" : ""} · {formatBS(d)}</option>)}
            </select>
          </label>
          <div aria-live="polite">
            {!key && <p className="text-sm text-slate-500">Choose a service and a day to see the free times.</p>}
            {key && !ready && <p className="text-sm text-slate-500">Looking for free times...</p>}
            {ready?.failed && <p className="text-sm text-red-700">Could not load the free times. <button type="button" className="min-h-11 underline" onClick={() => setRound((r) => r + 1)}>Try again</button></p>}
            {ready && !ready.failed && ready.times?.length === 0 && <p className="text-sm text-slate-600">No free times on this day. Please try another day.</p>}
            {ready?.times && ready.times.length > 0 && (
              <div role="group" aria-label="Free times" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {ready.times.map((t) => (
                  <button key={t} type="button" aria-pressed={form.time === t} onClick={() => pick({ time: t })} style={form.time === t ? chosen : undefined} className={tile + " !px-2 tabular-nums"}>{clock(t)}</button>
                ))}
              </div>
            )}
          </div>
        </fieldset>

        <fieldset className="min-w-0 space-y-4">
          <legend className="mb-2 font-semibold">{page.people.length > 1 ? 4 : 3}. Your details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-sm font-medium">Your name</span>
              <input className={field} aria-invalid={error.field === "name" || undefined} value={form.name} onChange={type("name")} maxLength={100} autoComplete="name" required />
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-medium">Phone</span>
              <input className={field} aria-invalid={error.field === "phone" || undefined} value={form.phone} onChange={type("phone")} maxLength={20} inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" required />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Note <span className="text-xs font-normal text-slate-500">(optional)</span></span>
            <textarea className={field} rows={2} value={form.note} onChange={type("note")} maxLength={300} />
          </label>
        </fieldset>

        {/* Hidden from people; automatic spam that fills every box gives itself away here. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={type("website")} /></label>
        </div>

        {error.text && <p role="alert" className="text-sm text-red-700">{error.text}</p>}
        <button type="submit" disabled={sending} style={{ backgroundColor: color }} className="min-h-12 w-full rounded-xl px-6 py-3 font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60">
          {sending ? "Sending..." : "Ask for this time"}
        </button>
        <p className="text-center text-xs text-slate-500">The salon confirms every booking. Your details go only to {page.salon}. Times are Nepal time.</p>
      </form>
    </div>
  );
}
