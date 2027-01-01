import Tabs from "../components/ui/Tabs.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { ListSkeleton } from "../components/ui/Skeleton.jsx";
import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { AnimatePresence, motion } from "motion/react";
import { Phone, Plus, Search, UserRound, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { SCHOOL_CLASSES, byRoll, classOrder, cleanPerson, peopleWords, positionsFor } from "../lib/people.js";
import { deleteStaffPhoto, uploadStaffPhoto, validateImageFile } from "../utils/imageUpload.js";
import { useStaffPhotoLinks } from "../lib/staffPhotos.js";
import { Badge } from "../components/ui/Card.jsx";
import ListPhoto from "../components/school/ListPhoto.jsx";
import { PeoplePhotoCheck } from "../components/school/PhotoChecks.jsx";
import GuardianAccess from "../components/school/GuardianAccess.jsx";

// Employees for every business; schools also keep students by class. Owners and admins edit here.
// Students do not log in, and we keep no date of birth or student photos.
// Staff photos are private files: only the team can open them, through short-lived links (migration 0022).

const input = "w-full rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";
const EMPTY = { full_name: "", position: "", class_name: "", section: "", roll_no: "", phone: "", guardian_name: "", guardian_phone: "", joined_on: "", notes: "", photo_url: null, active: true };

function Initials({ person, photo, onPhotoError }) {
  // The address that failed to load: show the letters instead (a new link is asked for once).
  const [failed, setFailed] = useState("");
  if (photo && photo !== failed) {
    return <img src={photo} alt="" onError={() => { setFailed(photo); onPhotoError?.(person); }} className="h-10 w-10 shrink-0 rounded-full object-cover" />;
  }
  const letters = person.full_name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-100 text-sm font-semibold text-forest-800">{letters || <UserRound className="h-4 w-4" />}</span>;
}

function PersonForm({ business, kind, person, classes, team = [], linkedBy = new Map(), onSaved, onClose }) {
  const school = hasModule(business, "school.classes");
  const [form, setForm] = useState(person ? { ...EMPTY, ...person, joined_on: person.joined_on ?? "" } : EMPTY);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const words = peopleWords(business.business_type);

  async function save(e) {
    e.preventDefault();
    const checked = cleanPerson(form, kind);
    if (checked.error) return setError(checked.error);
    setBusy(true);
    setError("");
    const row = { ...checked.row };
    if (file) {
      try {
        // A private file. A photo saved before migration 0022 had a public link: it is no longer used.
        row.photo_path = await uploadStaffPhoto(business.id, file, 400);
        row.photo_url = null;
      } catch (err) {
        setBusy(false);
        return setError("Could not upload the photo: " + (err?.message || "try again."));
      }
    }
    const res = person
      ? await supabase.from("people").update(row).eq("id", person.id).eq("business_id", business.id)
      : await supabase.from("people").insert({ ...row, business_id: business.id });
    setBusy(false);
    if (res.error) {
      if (row.photo_path) deleteStaffPhoto(row.photo_path); // nothing was saved, so nothing uses the new file
      if (res.error.code === "23505") return setError("That login is already linked to someone else.");
      return setError("Not saved: " + res.error.message);
    }
    // The private photo it replaces is no longer used by anyone.
    if (row.photo_path && person?.photo_path && person.photo_path !== row.photo_path) deleteStaffPhoto(person.photo_path);
    onSaved(person ? "Saved." : (kind === "student" ? "Student" : words.staffOne[0].toUpperCase() + words.staffOne.slice(1)) + " added.");
  }

  async function remove() {
    const what = kind === "student" ? "this student" : "this person";
    if (!window.confirm("Delete " + what + " and all their attendance? This cannot be undone. To keep their history, mark them as left instead.")) return;
    setBusy(true);
    const { error: err } = await supabase.from("people").delete().eq("id", person.id).eq("business_id", business.id);
    setBusy(false);
    // A student with fee records (migration 0019) cannot be deleted, so the money history stays complete.
    if (err) return setError(err.code === "23503" ? "Not deleted: this " + (kind === "student" ? "student" : "person") + " has fee records. Mark them as left instead." : "Not deleted: " + err.message);
    deleteStaffPhoto(person.photo_path); // their photo goes with them
    onSaved("Deleted.");
  }

  return (
    <motion.form initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} onSubmit={save} className="glass space-y-3 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{person ? "Edit " + person.full_name : kind === "student" ? "Add a student" : "Add a " + words.staffOne}</h2>
        <button type="button" onClick={onClose} aria-label="Close form" className="rounded-full p-1 text-slate-500 hover:bg-black/5"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Full name<input className={input} value={form.full_name} maxLength={100} onChange={(e) => set("full_name", e.target.value)} required /></label>
        {kind === "staff" ? (
          <label className="text-sm">Position
            <input className={input} list="positions" value={form.position} maxLength={60} placeholder={positionsFor(business.business_type)[0]} onChange={(e) => set("position", e.target.value)} />
            <datalist id="positions">{positionsFor(business.business_type).map((p) => <option key={p} value={p} />)}</datalist>
          </label>
        ) : (
          <label className="text-sm">Class
            <input className={input} list="classes" value={form.class_name} maxLength={40} placeholder="Grade 5" onChange={(e) => set("class_name", e.target.value)} required />
          </label>
        )}
        <datalist id="classes">{[...new Set([...SCHOOL_CLASSES, ...classes])].map((c) => <option key={c} value={c} />)}</datalist>
        {kind === "student" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Section<input className={input} value={form.section} maxLength={10} placeholder="A" onChange={(e) => set("section", e.target.value)} /></label>
              <label className="text-sm">Roll no.<input className={input} value={form.roll_no} maxLength={10} inputMode="numeric" onChange={(e) => set("roll_no", e.target.value)} /></label>
            </div>
            <label className="text-sm">Guardian's name<input className={input} value={form.guardian_name} maxLength={100} onChange={(e) => set("guardian_name", e.target.value)} /></label>
            <label className="text-sm">Guardian's phone<input className={input} value={form.guardian_phone} maxLength={20} inputMode="tel" placeholder="98XXXXXXXX" onChange={(e) => set("guardian_phone", e.target.value)} /></label>
          </>
        ) : (
          <>
            <label className="text-sm">Phone<input className={input} value={form.phone} maxLength={20} inputMode="tel" placeholder="98XXXXXXXX" onChange={(e) => set("phone", e.target.value)} /></label>
            {school && (
              <label className="text-sm">Class teacher of (optional)<input className={input} list="classes" value={form.class_name} maxLength={40} onChange={(e) => set("class_name", e.target.value)} /></label>
            )}
            <label className="text-sm">Photo (optional)
              <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-slate-300 file:bg-sage-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-900 hover:file:bg-sage-200"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  const problem = f ? validateImageFile(f) : "";
                  setError(problem);
                  setFile(problem ? null : f ?? null);
                }} />
            </label>
          </>
        )}
        {school && kind === "staff" && (
          <label className="text-sm sm:col-span-2">Their NIRMAAN login (for teachers)
            <select className={input} value={form.user_id ?? ""} onChange={(e) => set("user_id", e.target.value || null)}>
              <option value="">Not linked</option>
              {team.map((m) => {
                const other = linkedBy.get(m.user_id);
                const taken = other && other.id !== person?.id;
                return (
                  <option key={m.user_id} value={m.user_id} disabled={taken}>
                    {(m.full_name || m.email || "Team member") + (m.full_name && m.email ? " · " + m.email : "") + (taken ? " (linked to " + other.full_name + ")" : "")}
                  </option>
                );
              })}
            </select>
            <span className="mt-1 block text-xs text-slate-500">
              Once linked, they can add tests and enter marks for the subjects they teach and the class they lead.
              {team.length <= 1 && <> Invite them first in <Link className="underline" to="/settings">Settings</Link>.</>}
            </span>
          </label>
        )}
        {school && kind === "student" && person?.active && <GuardianAccess person={person} />}
        <label className="text-sm">Joined on (optional)<input type="date" className={input} value={form.joined_on} onChange={(e) => set("joined_on", e.target.value)} /></label>
        <label className="text-sm sm:col-span-2">Notes (optional)<textarea className={input} rows={2} maxLength={300} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></label>
        {person && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!form.active} onChange={(e) => set("active", !e.target.checked)} />
            {kind === "student" ? "Has left the school" : "No longer works here"} (kept for records, hidden from attendance)
          </label>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} className="rounded-full bg-forest-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : person ? "Save" : "Add"}</button>
        <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm text-slate-600 hover:bg-sage-100">Cancel</button>
        {person && <button type="button" disabled={busy} onClick={remove} className="ml-auto text-sm text-red-600 hover:underline">Delete</button>}
      </div>
    </motion.form>
  );
}

export default function People() {
  const { business, role } = useShell();
  const school = hasModule(business, "school.classes");
  const words = peopleWords(business?.business_type);
  const isAdmin = role === "owner" || role === "admin";
  const [tab, setTab] = useState("staff");
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [showLeft, setShowLeft] = useState(false);
  const [editing, setEditing] = useState(null); // null, "new" or a person
  const [message, setMessage] = useState("");
  const [team, setTeam] = useState([]);

  // School teachers are linked to the login they use, so the team list is needed to pick one.
  useEffect(() => {
    if (!business || !school || !isAdmin) return;
    supabase.rpc("list_team", { p_business_id: business.id }).then(({ data }) => setTeam(data ?? []));
  }, [business, school, isAdmin]);

  const load = useCallback(async () => {
    if (!business) return;
    const { data, error } = await supabase.from("people").select("*").eq("business_id", business.id).order("full_name").limit(3000);
    if (error) setMessage("Could not load: " + error.message);
    else setPeople(data);
    setLoading(false);
  }, [business]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const refresh = () => load();
    window.addEventListener("nirmaan:people-changed", refresh);
    return () => window.removeEventListener("nirmaan:people-changed", refresh);
  }, [load]);

  const kind = school && tab === "students" ? "student" : "staff";
  const { photoFor, retry: retryPhoto } = useStaffPhotoLinks(people);
  const linkedBy = useMemo(() => new Map(people.filter((p) => p.user_id).map((p) => [p.user_id, p])), [people]);
  const classes = useMemo(() => [...new Set(people.filter((p) => p.kind === "student" && p.class_name).map((p) => p.class_name))].sort(classOrder), [people]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people
      .filter((p) => p.kind === kind && (showLeft || p.active))
      .filter((p) => !classFilter || kind !== "student" || p.class_name === classFilter)
      .filter((p) => !q || [p.full_name, p.position, p.class_name, p.roll_no, p.phone, p.guardian_name].some((v) => v?.toLowerCase().includes(q)));
  }, [people, kind, showLeft, classFilter, query]);
  const groups = useMemo(() => {
    if (kind !== "student") return [["", shown]];
    const m = new Map();
    for (const p of shown) m.set(p.class_name, [...(m.get(p.class_name) ?? []), p]);
    return [...m.entries()].sort((a, b) => classOrder(a[0], b[0])).map(([c, list]) => [c, list.sort(byRoll)]);
  }, [shown, kind]);

  if (!business) return null;
  if (!isAdmin) {
    return <div className="mx-auto max-w-xl p-6"><p className="glass rounded-2xl p-5 text-sm">Only the owner or an admin can manage people. You can still <Link className="underline" to="/attendance">mark attendance</Link>.</p></div>;
  }
  const activeCount = (k) => people.filter((p) => p.kind === k && p.active).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-5 sm:p-6 !pb-28">
      <PageHeader title="People"
          text={<>{school ? activeCount("staff") + " staff and " + activeCount("student") + " students." : activeCount("staff") + " employees."} Only your team can see this list.</>}>
        <div className="flex gap-2">
          <Link to="/attendance" className="rounded-full border border-sage-300 bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-white">Attendance</Link>
          <button type="button" onClick={() => setEditing("new")} className="inline-flex items-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> Add {kind === "student" ? "student" : words.staffOne}
          </button>
        </div>
      </PageHeader>

      {school && (
        <Tabs label="Who" items={[["staff", words.staff], ["students", words.student]]} value={tab} onChange={(id) => { setTab(id); setEditing(null); setClassFilter(""); }} />
      )}

      {school && !loading && (
        <ListPhoto key={kind} business={business} role={role} list={kind === "student" ? "students" : "staff"} label={kind === "student" ? "Add students from a photo" : "Add staff from a photo"}>
          {({ page, done }) => <PeoplePhotoCheck kind={kind} page={page} business={business} people={people} onSaved={(text) => { done(text); load(); }} />}
        </ListPhoto>
      )}

      <AnimatePresence>
        {editing && (
          <PersonForm key={editing === "new" ? "new" : editing.id} business={business} kind={kind} person={editing === "new" ? null : editing} classes={classes}
            team={team} linkedBy={linkedBy}
            onClose={() => setEditing(null)}
            onSaved={(text) => { setEditing(null); setMessage(text); load(); }} />
        )}
      </AnimatePresence>
      {message && <p className="text-sm text-forest-800" role="status">{message}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className={input + " pl-9"} placeholder="Search by name, position or phone" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search people" />
        </label>
        {kind === "student" && classes.length > 0 && (
          <select className={input + " w-auto"} value={classFilter} onChange={(e) => setClassFilter(e.target.value)} aria-label="Class">
            <option value="">All classes</option>
            {classes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          <input type="checkbox" checked={showLeft} onChange={(e) => setShowLeft(e.target.checked)} /> Show people who left
        </label>
      </div>

      {loading ? (
        <ListSkeleton />
      ) : shown.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">
          {query || classFilter ? "Nobody matches." : kind === "student" ? "No students yet. Add them one by one, or from a photo of your list." : "No one here yet. Add your first " + words.staffOne + "."}
        </div>
      ) : (
        groups.map(([cls, list]) => (
          <section key={cls || "all"} className="space-y-2">
            {cls && <h2 className="text-sm font-semibold text-slate-600">{cls} · {list.length}</h2>}
            <ul className="glass divide-y divide-black/5 overflow-hidden rounded-2xl">
              {list.map((p) => (
                <li key={p.id} className={"flex items-center gap-3 px-4 py-3 " + (p.active ? "" : "opacity-55")}>
                  {p.kind === "staff" ? <Initials person={p} photo={photoFor(p)} onPhotoError={retryPhoto} /> :<span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-100 text-xs font-semibold text-forest-800">{p.roll_no || "–"}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium">
                      <span className="truncate">{p.full_name}</span>
                      {!p.active && <span className="text-xs text-slate-500">(left)</span>}
                      {school && p.kind === "staff" && p.active && (
                        <Badge tone={p.user_id ? "good" : "neutral"}>{p.user_id ? "Login linked" : "No login"}</Badge>
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-600">
                      {p.kind === "staff"
                        ? [p.position, p.class_name && "Class teacher, " + p.class_name].filter(Boolean).join(" · ") || "No position yet"
                        : [p.section && "Section " + p.section, p.guardian_name ? "Guardian: " + p.guardian_name : p.guardian_phone && "Guardian's phone saved"].filter(Boolean).join(" · ") || "No guardian details yet"}
                    </p>
                  </div>
                  {(p.phone || p.guardian_phone) && (
                    <a href={"tel:" + (p.phone || p.guardian_phone).replace(/[^\d+]/g, "")} aria-label={"Call " + (p.kind === "student" ? "guardian of " : "") + p.full_name}
                      className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-sage-100 hover:text-slate-900">
                      <Phone className="h-4 w-4" />
                    </a>
                  )}
                  <button type="button" onClick={() => setEditing(p)} className="min-h-11 rounded-full px-4 py-2 text-sm font-semibold text-forest-800 hover:bg-sage-100">Edit</button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
