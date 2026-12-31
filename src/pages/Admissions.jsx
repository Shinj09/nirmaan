import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { ArrowLeft, Check, Copy, ExternalLink, MessageCircle, Phone, Search, Trash2, UserPlus } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { SCHOOL_CLASSES, classOrder, localDay } from "../lib/people.js";
import { classLabel } from "../lib/school.js";
import { useSchool } from "../lib/useSchool.js";
import { formatBS, formatBoth } from "../lib/bsDate.js";
import { STATUSES, admissionError, ageOn, applyPath, countByStatus, defaultSession, phoneLinks, statusInfo } from "../lib/admissions.js";
import { Badge, Field, fieldClass } from "../components/ui/Card.jsx";

// /admissions: the school's online admission form (open or closed) and the applications families send through it.
// Owners and admins only; the database (migration 0020) refuses everyone else. Enrolling an accepted child adds
// them to People as a student. Families never log in: they use the public form at /s/<school>/apply.

const primary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60";
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-sage-300 hover:bg-sage-100 disabled:opacity-60";
const recount = () => window.dispatchEvent(new Event("nirmaan:recount"));

export default function Admissions() {
  const { business, role, ready } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const allowed = Boolean(business && isAdmin && hasModule(business, "school.admissions"));
  const [params, setParams] = useSearchParams();
  const openId = params.get("a");
  const school = useSchool(allowed ? business : null);
  const [settings, setSettings] = useState(/** @type {any} */ (undefined));
  const [apps, setApps] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!allowed) return;
    const [s, a] = await Promise.all([
      supabase.from("admission_settings").select("business_id, is_open, session, classes, intro").eq("business_id", business.id).maybeSingle(),
      supabase.from("admission_applications").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).limit(1000),
    ]);
    const failed = s.error || a.error;
    setError(failed ? admissionError(failed, "Could not load admissions. Please reload the page.") : "");
    setSettings(s.error ? null : s.data);
    setApps(a.data ?? []);
  }, [allowed, business]);
  useEffect(() => {
    load();
  }, [load]);

  if (!ready) return <p className="p-6 text-sm text-slate-500">Loading...</p>;
  if (!allowed) {
    const text = !business || !hasModule(business, "school.admissions") ? "Admissions are for schools." : "Only the owner and admins can see admissions.";
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">{text}</div></div>;
  }

  if (openId) {
    const app = apps?.find((x) => x.id === openId);
    return (
      <div className="mx-auto max-w-3xl space-y-5 p-6 pb-28">
        <button type="button" className={secondary} onClick={() => setParams({})}><ArrowLeft className="h-4 w-4" /> All applications</button>
        {apps === null && <p className="text-sm text-slate-500">Loading...</p>}
        {apps !== null && !app && <p className="glass rounded-2xl p-6 text-sm text-slate-600">This application was not found. It may have been deleted.</p>}
        {app && <Application key={app.id} app={app} classes={school.classes} onChanged={load} onDeleted={() => { setParams({}); load(); }} />}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 pb-28">
      <header>
        <h1 className="text-2xl font-bold">Admissions</h1>
        <p className="text-sm text-slate-600">Families apply online; you call them back, decide, and enrol the child as a student. Only the owner and admins see this page.</p>
      </header>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {settings !== undefined && !error && <FormSettings business={business} settings={settings} classes={school.classes} onSaved={load} />}
      <ApplicationList apps={apps} formOpen={Boolean(settings?.is_open)} onOpen={(id) => setParams({ a: id })} />
    </div>
  );
}

function FormSettings({ business, settings, classes, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const link = window.location.origin + applyPath(business.slug);
  const open = Boolean(settings?.is_open);

  async function save(patch) {
    setSaving(true);
    setError("");
    const row = {
      is_open: patch.is_open ?? open,
      session: patch.session ?? settings?.session ?? defaultSession(localDay()),
      classes: patch.classes ?? settings?.classes ?? [],
      intro: patch.intro ?? settings?.intro ?? "",
    };
    // A school's first save makes its row; later saves change it. The application counter is never sent.
    const { error: failed } = settings
      ? await supabase.from("admission_settings").update({ ...row, updated_at: new Date().toISOString() }).eq("business_id", business.id)
      : await supabase.from("admission_settings").insert({ business_id: business.id, ...row });
    setSaving(false);
    if (failed) {
      setError(admissionError(failed, "Could not save. Please try again."));
      return false;
    }
    await onSaved();
    return true;
  }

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
    <section className="glass space-y-4 rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Online application form</h2>
          <p className="text-sm text-slate-600">
            {open
              ? `Open${settings.session ? " for " + settings.session : ""}. Families can apply from the link below${settings.classes.length ? ` for ${settings.classes.length} ${settings.classes.length === 1 ? "class" : "classes"}` : ""}.`
              : "Closed. Nobody can apply online until you open it."}
          </p>
        </div>
        <Badge tone={open ? "good" : "neutral"}>{open ? "Open" : "Closed"}</Badge>
      </div>

      {open && (
        <div className="space-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <code className="min-w-0 max-w-full truncate rounded-lg bg-white/80 px-3 py-2 text-sm ring-1 ring-sage-200">{link}</code>
            <button type="button" className={secondary} onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy link"}</button>
            <a className={secondary} href={applyPath(business.slug)} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Open form</a>
          </div>
          <p className="text-xs text-slate-500">Share this link on Facebook or by message. While admissions are open, your published website also shows an "Admissions are open" bar that links here.</p>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {editing ? (
        <SettingsForm settings={settings} classes={classes} saving={saving} onCancel={() => setEditing(false)}
          onSave={async (patch) => { if (await save(patch)) setEditing(false); }} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {open ? (
            <button type="button" className={secondary} disabled={saving} onClick={() => save({ is_open: false })}>Close admissions</button>
          ) : (
            <button type="button" className={primary} disabled={saving} onClick={() => (settings ? save({ is_open: true }) : setEditing(true))}>
              <UserPlus className="h-4 w-4" /> Open admissions
            </button>
          )}
          <button type="button" className={secondary} onClick={() => setEditing(true)}>Edit the form</button>
        </div>
      )}
    </section>
  );
}

function SettingsForm({ settings, classes, saving, onCancel, onSave }) {
  const options = useMemo(() => {
    const names = new Set([...classes.map((c) => c.name), ...(settings?.classes ?? [])]);
    const list = names.size ? [...names] : [...SCHOOL_CLASSES];
    return list.sort(classOrder);
  }, [classes, settings]);
  const [session, setSession] = useState(settings?.session || defaultSession(localDay()));
  const [chosen, setChosen] = useState(() => new Set(settings?.classes ?? []));
  const [intro, setIntro] = useState(settings?.intro ?? "");
  const [extra, setExtra] = useState("");
  const [extras, setExtras] = useState(/** @type {string[]} */ ([]));
  const [error, setError] = useState("");
  const shown = useMemo(() => [...new Set([...options, ...extras])].sort(classOrder), [options, extras]);

  function toggle(name) {
    setChosen((set) => {
      const next = new Set(set);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }
  function addExtra() {
    const name = extra.trim().slice(0, 40);
    if (!name) return;
    setExtras((s) => [...s, name]);
    setChosen((set) => new Set([...set, name]));
    setExtra("");
  }
  function submit(e) {
    e.preventDefault();
    if (session.trim().length > 40) return setError("The session name can have up to 40 letters.");
    if (intro.length > 600) return setError("The welcome note can have up to 600 letters.");
    if (chosen.size > 40) return setError("Choose up to 40 classes.");
    onSave({ session: session.trim(), classes: shown.filter((c) => chosen.has(c)), intro: intro.trim(), is_open: settings ? settings.is_open : true });
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl bg-white/70 p-4 ring-1 ring-sage-200">
      <Field label="School year (session)" hint="Shown on the form, like 2083.">
        {(p) => <input {...p} className={fieldClass + " max-w-xs"} value={session} onChange={(e) => setSession(e.target.value)} maxLength={40} />}
      </Field>
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-medium text-slate-700">Classes taking new students</legend>
        <p className="text-xs text-slate-500">Families choose one of these. Choose none to let them type any class.</p>
        <div className="flex flex-wrap gap-2">
          {shown.map((name) => (
            <label key={name} className={"inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-sm ring-1 " + (chosen.has(name) ? "bg-forest-900 text-white ring-forest-900" : "bg-white text-slate-700 ring-sage-300")}>
              <input type="checkbox" className="sr-only" checked={chosen.has(name)} onChange={() => toggle(name)} />
              {chosen.has(name) && <Check className="h-4 w-4" aria-hidden="true" />}
              {name}
            </label>
          ))}
        </div>
        <div className="flex max-w-sm gap-2">
          <input aria-label="Another class" className={fieldClass} value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={40} placeholder="Another class, like Montessori"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addExtra(); } }} />
          <button type="button" className={secondary} onClick={addExtra}>Add</button>
        </div>
      </fieldset>
      <Field label="Welcome note (optional)" hint="For example: what to bring for the entrance test, or the last date to apply.">
        {(p) => <textarea {...p} className={fieldClass} rows={3} value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={600} />}
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary} disabled={saving}>{saving ? "Saving..." : settings ? "Save" : "Save and open admissions"}</button>
        <button type="button" className={secondary} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function ApplicationList({ apps, formOpen, onOpen }) {
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const counts = useMemo(() => countByStatus(apps ?? []), [apps]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (apps ?? []).filter((a) => (!status || a.status === status) && (!q || a.student_name.toLowerCase().includes(q)
      || a.guardian_name.toLowerCase().includes(q) || a.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "-") || String(a.app_no) === q));
  }, [apps, status, query]);

  if (apps === null) return <p className="text-sm text-slate-500">Loading...</p>;
  if (apps.length === 0) {
    return (
      <p className="glass rounded-2xl p-6 text-sm text-slate-600">
        No applications yet. {formOpen ? "They appear here as soon as a family sends the form." : "Open admissions above, then share the link with families."}
      </p>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show applications">
        {[{ id: "", name: "All" }, ...STATUSES].map((s) => {
          const n = s.id ? counts[s.id] : apps.length;
          if (s.id && n === 0) return null;
          return (
            <button key={s.id || "all"} type="button" aria-pressed={status === s.id} onClick={() => setStatus(s.id)}
              className={"min-h-11 rounded-full px-4 py-2 text-sm " + (status === s.id ? "bg-forest-900 text-white" : "bg-white/70 text-slate-700 ring-1 ring-sage-200 hover:bg-white")}>
              {s.name} <span className="tabular-nums opacity-80">{n}</span>
            </button>
          );
        })}
      </div>
      <label className="relative block max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" className={fieldClass + " pl-10"} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, phone or reference no." aria-label="Search applications" />
      </label>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-500">No applications match.</p>
      ) : (
        <ul className="glass divide-y divide-sage-200/70 overflow-hidden rounded-2xl">
          {shown.slice(0, 300).map((a) => {
            const s = statusInfo(a.status);
            return (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a.id)} className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-white/60">
                  <span className="w-10 shrink-0 text-xs tabular-nums text-slate-500">#{a.app_no}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.student_name} <span className="font-normal text-slate-500">· {a.class_applied}</span></span>
                    <span className="block truncate text-xs text-slate-500">{a.guardian_name} · {a.phone} · {formatBS(localDay(new Date(a.created_at))) || localDay(new Date(a.created_at))}</span>
                  </span>
                  <Badge tone={s.tone}>{s.name}</Badge>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > 300 && <p className="text-xs text-slate-500">Showing the latest 300. Search to find older ones.</p>}
    </section>
  );
}

function Application({ app, classes, onChanged, onDeleted }) {
  const [note, setNote] = useState(app.office_note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const s = statusInfo(app.status);
  const links = phoneLinks(app.phone);
  const received = localDay(new Date(app.created_at));
  const age = app.date_of_birth ? ageOn(app.date_of_birth, localDay()) : null;

  // Opening a new application counts as starting to review it, so the red number goes down.
  useEffect(() => {
    if (app.status !== "new") return;
    supabase.rpc("set_admission_status", { p_id: app.id, p_status: "reviewing", p_note: null }).then(({ error: failed }) => {
      if (!failed) {
        recount();
        onChanged();
      }
    });
  }, [app.id, app.status, onChanged]);

  async function setStatus(next) {
    setBusy(true);
    setError("");
    setMessage("");
    const { error: failed } = await supabase.rpc("set_admission_status", { p_id: app.id, p_status: next, p_note: note });
    setBusy(false);
    if (failed) return setError(admissionError(failed, "Could not save. Please try again."));
    setMessage(next === app.status ? "Note saved." : "Marked as " + statusInfo(next).name.toLowerCase() + ".");
    recount();
    onChanged();
  }

  async function remove() {
    const enrolledText = app.person_id ? " The student stays on People." : "";
    if (!window.confirm(`Delete the application from ${app.guardian_name} for ${app.student_name}? This cannot be undone.${enrolledText}`)) return;
    setBusy(true);
    const { error: failed } = await supabase.from("admission_applications").delete().eq("id", app.id);
    setBusy(false);
    if (failed) return setError(admissionError(failed, "Could not delete. Please try again."));
    recount();
    onDeleted();
  }

  const rows = [
    ["Class applying for", app.class_applied + (app.session ? ` (session ${app.session})` : "")],
    ["Date of birth", app.date_of_birth ? formatBoth(app.date_of_birth) + (age !== null ? ` · ${age} ${age === 1 ? "year" : "years"} old` : "") : ""],
    ["Gender", { girl: "Girl", boy: "Boy", other: "Other" }[app.gender] ?? ""],
    ["Previous school", app.previous_school],
    ["Parent or guardian", app.guardian_name + (app.relation ? ` (${app.relation})` : "")],
    ["Email", app.email],
    ["Address", app.address],
  ].filter(([, v]) => v);

  return (
    <article className="space-y-5">
      <header className="glass space-y-3 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold">{app.student_name}</h1>
            <p className="text-sm text-slate-600">Application no. {app.app_no} · received {formatBoth(received) || received}</p>
          </div>
          <Badge tone={s.tone}>{s.name}</Badge>
        </div>
        {links && (
          <div className="flex flex-wrap gap-2">
            <a className={primary} href={links.tel}><Phone className="h-4 w-4" /> Call {app.phone}</a>
            <a className={secondary} href={links.whatsapp} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
          </div>
        )}
      </header>

      <section className="glass rounded-2xl p-5">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{k}</dt>
              <dd className="break-words text-sm">{v}</dd>
            </div>
          ))}
        </dl>
        {app.message && (
          <div className="mt-4 rounded-xl bg-white/70 p-3 ring-1 ring-sage-200">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Message from the family</p>
            <p className="whitespace-pre-line break-words text-sm">{app.message}</p>
          </div>
        )}
      </section>

      {app.status === "enrolled" ? (
        <section className="glass space-y-2 rounded-2xl p-5">
          <h2 className="font-semibold">Enrolled</h2>
          <p className="text-sm text-slate-600">
            {app.person_id ? <>{app.student_name} is a student now. <Link className="font-medium underline" to="/people">Open People</Link> to add a photo or make a guardian code for the parents.</> : "The student record was later removed from People."}
          </p>
        </section>
      ) : (
        <>
          <section className="glass space-y-3 rounded-2xl p-5">
            <h2 className="font-semibold">Decision</h2>
            <Field label="Office note (only the owner and admins see this)" hint="For example: entrance test on Monday at 10.">
              {(p) => <textarea {...p} className={fieldClass} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}
            </Field>
            <div className="flex flex-wrap gap-2">
              {STATUSES.filter((x) => x.id !== "enrolled" && x.id !== "new").map((x) => (
                <button key={x.id} type="button" disabled={busy} aria-pressed={app.status === x.id} onClick={() => setStatus(x.id)}
                  className={app.status === x.id ? primary : secondary}>
                  {x.name}
                </button>
              ))}
              <button type="button" disabled={busy || note === app.office_note} className={secondary} onClick={() => setStatus(app.status)}>Save note</button>
            </div>
            {message && <p role="status" className="text-sm text-forest-800">{message}</p>}
          </section>
          {app.status !== "declined" && <Enrol app={app} classes={classes} onDone={() => { recount(); onChanged(); }} />}
        </>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="button" className={secondary + " text-red-700"} disabled={busy} onClick={remove}><Trash2 className="h-4 w-4" /> Delete application</button>
    </article>
  );
}

function Enrol({ app, classes, onDone }) {
  const match = classes.find((c) => c.name.trim().toLowerCase() === app.class_applied.trim().toLowerCase());
  const [pick, setPick] = useState(match ? match.id : "");
  const [typed, setTyped] = useState({ name: app.class_applied, section: "" });
  const [roll, setRoll] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function enrol(e) {
    e.preventDefault();
    const klass = classes.length ? classes.find((c) => c.id === pick) : { name: typed.name.trim(), section: typed.section.trim() };
    if (!klass || !klass.name) return setError("Choose the class the child joins.");
    if (!window.confirm(`Enrol ${app.student_name} in ${classLabel(klass)}? They are added to People as a student.`)) return;
    setBusy(true);
    setError("");
    const { error: failed } = await supabase.rpc("enrol_applicant", { p_id: app.id, p_class_name: klass.name, p_section: klass.section ?? "", p_roll_no: roll.trim() });
    setBusy(false);
    if (failed) return setError(admissionError(failed, "Could not enrol. Please try again."));
    onDone();
  }

  return (
    <form onSubmit={enrol} className="glass space-y-3 rounded-2xl p-5">
      <h2 className="font-semibold">Enrol as a student</h2>
      <p className="text-sm text-slate-600">When the child joins, enrol them here. Their name and the parent's name and phone go to People; nothing is typed twice.</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        {classes.length ? (
          <Field label="Class">
            {(p) => (
              <select {...p} className={fieldClass} value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Choose a class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
              </select>
            )}
          </Field>
        ) : (
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <Field label="Class">{(p) => <input {...p} className={fieldClass} value={typed.name} onChange={(e) => setTyped({ ...typed, name: e.target.value })} maxLength={40} />}</Field>
            <Field label="Section">{(p) => <input {...p} className={fieldClass} value={typed.section} onChange={(e) => setTyped({ ...typed, section: e.target.value })} maxLength={10} />}</Field>
          </div>
        )}
        <Field label="Roll no. (optional)">{(p) => <input {...p} className={fieldClass} value={roll} onChange={(e) => setRoll(e.target.value)} maxLength={10} />}</Field>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" className={primary} disabled={busy}><UserPlus className="h-4 w-4" /> {busy ? "Enrolling..." : "Enrol"}</button>
    </form>
  );
}
