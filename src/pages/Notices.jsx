import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { AnimatePresence, motion } from "motion/react";
import { Megaphone, Pin, Plus, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { localDay } from "../lib/people.js";
import { classLabel } from "../lib/school.js";
import { useSchool } from "../lib/useSchool.js";
import { formatBS, formatBoth } from "../lib/bsDate.js";
import { AUDIENCES, cleanNotice, sortNotices } from "../lib/notices.js";
import { Badge, Field, fieldClass } from "../components/ui/Card.jsx";

// School notices: whole school, staff room, or one class. Owners and admins post anything; a class
// teacher (login linked on People) posts to their own class. Everyone on the team reads them.
// Nothing is sent by SMS or email; guardians will see class notices once the guardian portal exists.

const EMPTY = { audience: "school", class_id: "", title: "", body: "", pinned: false, expires_on: "" };

function NoticeForm({ business, notice, isAdmin, myClasses, onSaved, onClose }) {
  const today = localDay();
  const [form, setForm] = useState(() =>
    notice ? { ...EMPTY, ...notice, class_id: notice.class_id ?? "", expires_on: notice.expires_on ?? "" } : { ...EMPTY, ...(isAdmin ? {} : { audience: "class", class_id: myClasses[0]?.id ?? "" }) },
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function save(e) {
    e.preventDefault();
    const checked = cleanNotice(form, { isAdmin, myClassIds: new Set(myClasses.map((c) => c.id)), today });
    if (checked.error) return setError(checked.error);
    setBusy(true);
    setError("");
    const res = notice
      ? await supabase.from("notices").update(checked.value).eq("id", notice.id).eq("business_id", business.id).select("id").single()
      : await supabase.from("notices").insert({ ...checked.value, business_id: business.id }).select("id").single(); // posted_by is filled in by the database
    setBusy(false);
    if (res.error) return setError(res.error.code === "42501" || res.error.code === "PGRST116" ? "You are not allowed to post this notice." : "Not saved: " + res.error.message);
    onSaved(notice ? "Notice updated." : "Notice posted.");
  }

  return (
    <motion.form initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} onSubmit={save} className="glass space-y-4 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{notice ? "Edit notice" : "New notice"}</h2>
        <button type="button" onClick={onClose} aria-label="Close form" className="grid h-11 w-11 place-items-center rounded-full text-slate-500 hover:bg-black/5"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Who is it for?">
          {(p) => (
            <select {...p} value={form.audience} onChange={set("audience")} className={fieldClass} disabled={!isAdmin}>
              {AUDIENCES.filter((a) => isAdmin || a.id === "class").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
        </Field>
        {form.audience === "class" && (
          <Field label="Class">
            {(p) => (
              <select {...p} value={form.class_id} onChange={set("class_id")} className={fieldClass} required>
                <option value="">Choose a class</option>
                {myClasses.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field label="Title" className="sm:col-span-2">
          {(p) => <input {...p} value={form.title} onChange={set("title")} maxLength={120} placeholder="e.g. School closed for Tihar" className={fieldClass} required />}
        </Field>
        <Field label="Message (optional)" className="sm:col-span-2">
          {(p) => <textarea {...p} rows={4} value={form.body} onChange={set("body")} maxLength={4000} className={fieldClass} />}
        </Field>
        <Field label="Show until (optional)" hint={form.expires_on ? formatBS(form.expires_on) + " BS. After this day it moves to old notices." : "Leave empty to keep it until you delete it."}>
          {(p) => <input {...p} type="date" min={today} value={form.expires_on} onChange={set("expires_on")} className={fieldClass} />}
        </Field>
        {isAdmin && (
          <label className="flex items-center gap-2 self-end pb-3 text-sm">
            <input type="checkbox" checked={form.pinned} onChange={set("pinned")} className="h-4 w-4" /> Pin to the top
          </label>
        )}
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="min-h-11 rounded-full bg-forest-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : notice ? "Save" : "Post notice"}</button>
        <button type="button" onClick={onClose} className="min-h-11 rounded-full px-4 py-2 text-sm text-slate-600 hover:bg-sage-100">Cancel</button>
      </div>
    </motion.form>
  );
}

export default function Notices() {
  const { business, role } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const school = useSchool(business);
  const today = localDay();
  const [userId, setUserId] = useState(null);
  const [notices, setNotices] = useState([]);
  const [names, setNames] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [showOld, setShowOld] = useState(false);
  const [editing, setEditing] = useState(null); // null, "new" or a notice
  const [message, setMessage] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);
  const load = useCallback(async () => {
    if (!business) return;
    const [n, team] = await Promise.all([
      supabase.from("notices").select("id, audience, class_id, title, body, pinned, expires_on, posted_by, created_at, updated_at")
        .eq("business_id", business.id).order("created_at", { ascending: false }).limit(500),
      supabase.rpc("list_team", { p_business_id: business.id }),
    ]);
    if (n.error) setMessage("Could not load notices: " + n.error.message);
    else setNotices(n.data);
    setNames(new Map((team.data ?? []).map((m) => [m.user_id, m.full_name || "Team member"])));
    setLoading(false);
  }, [business]);
  useEffect(() => {
    load();
  }, [load]);

  const me = useMemo(() => (userId ? school.people.find((p) => p.kind === "staff" && p.user_id === userId) ?? null : null), [school.people, userId]);
  const myClasses = useMemo(() => (isAdmin ? school.classes : school.classes.filter((c) => me && c.class_teacher_id === me.id)), [isAdmin, school.classes, me]);
  const myClassIds = useMemo(() => new Set(myClasses.map((c) => c.id)), [myClasses]);
  const classById = useMemo(() => new Map(school.classes.map((c) => [c.id, c])), [school.classes]);
  const canPost = isAdmin || myClasses.length > 0;
  const canManage = (n) => isAdmin || (n.posted_by === userId && n.audience === "class" && myClassIds.has(n.class_id));

  const shown = useMemo(() => {
    const list = filter === "all" ? notices : filter === "mine" ? notices.filter((n) => n.audience === "class" && myClassIds.has(n.class_id)) : notices.filter((n) => n.audience === filter);
    return sortNotices(list, today, showOld);
  }, [notices, filter, myClassIds, today, showOld]);
  const oldCount = notices.filter((n) => n.expires_on && n.expires_on < today).length;

  async function remove(n) {
    if (!window.confirm(`Delete the notice "${n.title}"? This cannot be undone.`)) return;
    const { error } = await supabase.from("notices").delete().eq("id", n.id).eq("business_id", business.id).select("id").single();
    if (error) return setMessage(error.code === "PGRST116" ? "You are not allowed to delete this notice." : "Not deleted: " + error.message);
    setMessage("Notice deleted.");
    load();
  }

  if (business && !hasModule(business, "school.notices")) {
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">Notices are for schools.</div></div>;
  }
  const audienceLabel = (n) => (n.audience === "class" ? (classById.get(n.class_id) ? classLabel(classById.get(n.class_id)) : "A class") : AUDIENCES.find((a) => a.id === n.audience)?.name);
  const filters = [["all", "All"], ["school", "Whole school"], ["staff", "Staff room"], ...(myClasses.length && !isAdmin ? [["mine", "My class"]] : []), ...(isAdmin ? [["class", "Class notices"]] : [])];

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6 pb-28">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Notices</h1>
          <p className="text-sm text-slate-600">For the whole school, the staff room or one class. Only your team sees them here; nothing is sent by SMS.</p>
        </div>
        {canPost && (
          <button type="button" onClick={() => setEditing("new")} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> New notice
          </button>
        )}
      </header>
      {!canPost && !school.loading && userId && (
        <p className="glass rounded-2xl p-4 text-sm text-slate-700" role="status">
          Class teachers can post to their class once the owner links their login on the People page and sets them as class teacher on Classes.
        </p>
      )}

      <AnimatePresence>
        {editing && (
          <NoticeForm key={editing === "new" ? "new" : editing.id} business={business} notice={editing === "new" ? null : editing} isAdmin={isAdmin} myClasses={myClasses}
            onClose={() => setEditing(null)} onSaved={(text) => { setEditing(null); setMessage(text); load(); }} />
        )}
      </AnimatePresence>
      {message && <p className="text-sm text-forest-800" role="status">{message}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Show">
          {filters.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}
              className={"min-h-11 rounded-full px-4 py-2 text-sm " + (filter === id ? "bg-forest-900 text-white" : "bg-white/70 text-slate-700 ring-1 ring-sage-200 hover:bg-white")}>{label}</button>
          ))}
        </div>
        {oldCount > 0 && (
          <label className="ml-auto flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> Show old notices ({oldCount})
          </label>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : shown.length === 0 ? (
        <div className="glass grid place-items-center gap-2 rounded-2xl p-10 text-center text-sm text-slate-600">
          <Megaphone className="h-6 w-6 text-slate-400" />
          {notices.length === 0 ? (canPost ? "No notices yet. Post the first one." : "No notices yet.") : "Nothing here."}
        </div>
      ) : (
        <ul className="space-y-3">
          {shown.map((n) => {
            const day = new Date(n.created_at);
            const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
            const expired = n.expires_on && n.expires_on < today;
            return (
              <li key={n.id} className={"glass-card rounded-2xl p-4 " + (expired ? "opacity-60" : "")}>
                <div className="flex flex-wrap items-center gap-2">
                  {n.pinned && <Badge tone="warn"><Pin className="h-3 w-3" aria-hidden="true" /> Pinned</Badge>}
                  <Badge tone={n.audience === "staff" ? "info" : n.audience === "class" ? "good" : "neutral"}>{audienceLabel(n)}</Badge>
                  {expired && <Badge>Ended</Badge>}
                </div>
                <h2 className="mt-2 font-semibold">{n.title}</h2>
                {n.body && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{n.body}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>{names.get(n.posted_by) ?? "Someone who left the team"} · {formatBoth(iso)}</span>
                  {n.expires_on && !expired && <span>Showing until {formatBS(n.expires_on) || n.expires_on}</span>}
                  {canManage(n) && (
                    <span className="ml-auto flex gap-1">
                      <button type="button" onClick={() => setEditing(n)} className="min-h-11 rounded-full px-3 font-semibold text-forest-800 hover:bg-sage-100">Edit</button>
                      <button type="button" onClick={() => remove(n)} className="min-h-11 rounded-full px-3 text-red-600 hover:bg-red-50">Delete</button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-slate-500">Holidays and exam dates go on the <Link to="/calendar" className="underline">school calendar</Link>.</p>
    </div>
  );
}
