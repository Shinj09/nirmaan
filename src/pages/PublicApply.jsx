import PageLoading from "../components/common/PageLoading.jsx";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, MapPin, Phone } from "lucide-react";
import { publicRpc } from "../lib/publicApi.js";
import { BS_MONTHS, bsMonthDays, formatBoth, fromBS, toBS } from "../lib/bsDate.js";
import { GENDERS, RELATIONS, checkApplication } from "../lib/admissions.js";
import { safeImage } from "../components/builder/siteLook.js";

// /s/:slug/apply: a school's online admission form. Visitors never log in. The page shows the form only while
// the school has admissions open, and every answer is checked again by submit_admission() (migration 0020).

const EMPTY = {
  student_name: "", gender: "", class_applied: "", previous_school: "", guardian_name: "", relation: "",
  phone: "", email: "", address: "", message: "", website: "",
};
const field = "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
const HEX = /^#[0-9a-fA-F]{6}$/;

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function PublicApply() {
  const { slug } = useParams();
  const [state, setState] = useState(/** @type {{status: string, form?: any, color?: string, logo?: string}} */ ({ status: "loading" }));

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [formRes, siteRes] = await Promise.all([
        publicRpc("admission_form", { p_slug: slug }),
        publicRpc("get_public_site", { p_slug: slug }),
      ]);
      if (cancelled) return;
      // The website gives the colour and logo when it is published; the form works without it.
      const site = siteRes.data;
      const color = HEX.test(site?.theme?.primaryColor ?? "") ? site.theme.primaryColor : "#1f3d2b";
      const logo = safeImage(site?.brand?.logoUrl);
      if (formRes.error) return setState({ status: "unavailable", color, logo });
      if (!formRes.data) return setState({ status: "notfound", color, logo });
      document.title = "Apply for admission · " + formRes.data.school;
      setState({ status: formRes.data.open ? "open" : "closed", form: formRes.data, color, logo });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state.status === "loading") return <PageLoading />;
  const school = state.form?.school;

  return (
    <div className="light-zone min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4">
          {state.logo && <img src={state.logo} alt="" className="h-10 w-10 rounded-md object-contain" />}
          <div className="min-w-0">
            <p style={{ color: state.color }} className="truncate text-lg font-bold">{school || "School admissions"}</p>
            <Link to={`/s/${encodeURIComponent(slug)}`} className="text-xs text-slate-500 underline-offset-2 hover:underline">
              Back to the school's website
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-8">
        {state.status === "notfound" && <Notice text="This school was not found." />}
        {state.status === "unavailable" && <Notice text="Online applications are not available right now. Please contact the school." />}
        {state.status === "closed" && (
          <Notice text={`${school} is not taking online applications right now. Please contact the school for admissions.`} />
        )}
        {state.status === "open" && <ApplyForm slug={slug} form={state.form} color={state.color} />}
      </main>
    </div>
  );
}

function Notice({ text }) {
  return <div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">{text}</div>;
}

function ApplyForm({ slug, form, color }) {
  const classes = Array.isArray(form.classes) ? form.classes : [];
  const [values, setValues] = useState(EMPTY);
  const [dob, setDob] = useState({ year: "", month: "", day: "" });
  const [error, setError] = useState({ field: "", text: "" });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(/** @type {null | {reference: number | null, phone: string}} */ (null));
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  const update = (k, v) => setValues((f) => ({ ...f, [k]: v }));

  const today = todayIso();
  const thisBs = toBS(today);
  const years = thisBs ? Array.from({ length: 26 }, (_, i) => thisBs.year - i) : [];
  const days = dob.year && dob.month ? bsMonthDays(Number(dob.year), Number(dob.month)) ?? [] : [];
  const dobIso = dob.year && dob.month && dob.day ? fromBS(Number(dob.year), Number(dob.month), Number(dob.day)) : "";
  const partDob = (dob.year || dob.month || dob.day) && !dobIso;

  async function submit(e) {
    e.preventDefault();
    setError({ field: "", text: "" });
    // Automatic spam fills the hidden box or sends within a second or two: pretend it worked.
    if (values.website || Date.now() - openedAt.current < 2500) {
      setDone({ reference: null, phone: values.phone.trim() });
      return;
    }
    if (partDob) return setError({ field: "date_of_birth", text: "Choose the year, month and day of birth, or leave all three empty." });
    const checked = checkApplication({ ...values, date_of_birth: dobIso || "" }, { classes, today });
    if (!checked.ok) return setError({ field: checked.field, text: checked.error });
    setSending(true);
    const { data, error: failed } = await publicRpc("submit_admission", { p_slug: slug, p_form: checked.value });
    setSending(false);
    if (failed) {
      // Only sentences written for families are shown; anything else becomes a plain message.
      const text = /^[A-Z][^<>]{3,160}\.$/.test(failed.message) ? failed.message : "Sorry, the application could not be sent. Please call the school.";
      return setError({ field: "", text });
    }
    setDone({ reference: typeof data?.reference === "number" ? data.reference : null, phone: checked.value.phone });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (done) {
    return (
      <div role="status" className="space-y-3 rounded-2xl bg-white p-8 text-center shadow-sm">
        <CheckCircle2 style={{ color }} className="mx-auto h-12 w-12" />
        <h1 className="text-xl font-bold">Application sent</h1>
        {done.reference !== null && (
          <p className="text-slate-700">Your reference number is <strong className="tabular-nums">{done.reference}</strong>. Keep it for when the school calls.</p>
        )}
        <p className="text-sm text-slate-600">{form.school} will contact you on {done.phone}. Sending a form does not yet confirm a place.</p>
      </div>
    );
  }

  const label = (text, hint) => (
    <span className="block">
      <span className="text-sm font-medium">{text}</span>
      {hint && <span className="ml-1 text-xs text-slate-500">{hint}</span>}
    </span>
  );
  const bad = (id) => (error.field === id ? " border-red-500 ring-2 ring-red-100" : "");

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">Apply for admission{form.session ? ` · ${form.session}` : ""}</h1>
        {form.intro && <p className="whitespace-pre-line text-slate-700">{form.intro}</p>}
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
          {form.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden="true" />{form.location}</span>}
          {form.phone && (
            <a href={"tel:" + form.phone.replace(/[^0-9+]/g, "")} className="inline-flex items-center gap-1.5 underline-offset-2 hover:underline">
              <Phone className="h-4 w-4" aria-hidden="true" />{form.phone}
            </a>
          )}
        </div>
      </div>

      <form onSubmit={submit} noValidate className="space-y-6 rounded-2xl bg-white p-5 shadow-sm sm:p-7">
        <fieldset className="min-w-0 space-y-4">
          <legend className="mb-1 text-base font-semibold">About the child</legend>
          <label className="block space-y-1">
            {label("Child's full name")}
            <input className={field + bad("student_name")} value={values.student_name} onChange={(e) => update("student_name", e.target.value)} maxLength={100} autoComplete="off" required />
          </label>
          <div className="space-y-1">
            {label("Date of birth in BS", "(optional)")}
            <div className="grid grid-cols-3 gap-2">
              <select aria-label="Birth year (BS)" className={field + bad("date_of_birth")} value={dob.year} onChange={(e) => setDob({ ...dob, year: e.target.value, day: "" })}>
                <option value="">Year</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select aria-label="Birth month (BS)" className={field + bad("date_of_birth")} value={dob.month} onChange={(e) => setDob({ ...dob, month: e.target.value, day: "" })}>
                <option value="">Month</option>
                {BS_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
              <select aria-label="Birth day (BS)" className={field + bad("date_of_birth")} value={dob.day} onChange={(e) => setDob({ ...dob, day: e.target.value })} disabled={!days.length}>
                <option value="">Day</option>
                {days.map((d) => <option key={d.day} value={d.day}>{d.day}</option>)}
              </select>
            </div>
            {dobIso && <p className="text-xs text-slate-500">{formatBoth(dobIso)}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              {label("Class applying for")}
              {classes.length ? (
                <select className={field + bad("class_applied")} value={values.class_applied} onChange={(e) => update("class_applied", e.target.value)} required>
                  <option value="">Choose a class</option>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              ) : (
                <input className={field + bad("class_applied")} value={values.class_applied} onChange={(e) => update("class_applied", e.target.value)} maxLength={40} placeholder="For example: Grade 1" required />
              )}
            </label>
            <label className="block space-y-1">
              {label("Gender", "(optional)")}
              <select className={field} value={values.gender} onChange={(e) => update("gender", e.target.value)}>
                {GENDERS.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            {label("Previous school", "(optional)")}
            <input className={field} value={values.previous_school} onChange={(e) => update("previous_school", e.target.value)} maxLength={120} />
          </label>
        </fieldset>

        <fieldset className="min-w-0 space-y-4">
          <legend className="mb-1 text-base font-semibold">Parent or guardian</legend>
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <label className="block space-y-1">
              {label("Full name")}
              <input className={field + bad("guardian_name")} value={values.guardian_name} onChange={(e) => update("guardian_name", e.target.value)} maxLength={100} autoComplete="name" required />
            </label>
            <label className="block space-y-1">
              {label("Relation to the child", "(optional)")}
              <select className={field} value={values.relation} onChange={(e) => update("relation", e.target.value)}>
                <option value="">Choose</option>
                {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              {label("Phone")}
              <input className={field + bad("phone")} value={values.phone} onChange={(e) => update("phone", e.target.value)} maxLength={20} inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" required />
            </label>
            <label className="block space-y-1">
              {label("Email", "(optional)")}
              <input className={field + bad("email")} type="email" value={values.email} onChange={(e) => update("email", e.target.value)} maxLength={100} autoComplete="email" />
            </label>
          </div>
          <label className="block space-y-1">
            {label("Address", "(optional)")}
            <input className={field + bad("address")} value={values.address} onChange={(e) => update("address", e.target.value)} maxLength={200} autoComplete="street-address" />
          </label>
          <label className="block space-y-1">
            {label("Anything the school should know", "(optional)")}
            <textarea className={field + bad("message")} rows={3} value={values.message} onChange={(e) => update("message", e.target.value)} maxLength={1000} />
          </label>
        </fieldset>

        {/* Hidden from people; automatic spam that fills every box gives itself away here. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={values.website} onChange={(e) => update("website", e.target.value)} />
          </label>
        </div>

        {error.text && <p role="alert" className="text-sm text-red-700">{error.text}</p>}
        <button type="submit" disabled={sending} style={{ backgroundColor: color }}
          className="min-h-12 w-full rounded-xl px-6 py-3 font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60">
          {sending ? "Sending..." : "Send application"}
        </button>
        <p className="text-center text-xs text-slate-500">
          Your answers go only to {form.school} and are used only for this admission. Documents are checked at the school, so none are asked for here.
        </p>
      </form>
    </div>
  );
}
