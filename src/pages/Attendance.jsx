import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { STATUSES, byRoll, classOrder, localDay, peopleWords, tally } from "../lib/people.js";
import { classKey, classLabel } from "../lib/school.js";
import { formatBS } from "../lib/bsDate.js";

// Daily attendance. Every team member can mark it (teachers, shift leads); each tap saves at once,
// and a mark can be corrected later the same way.

const shiftDay = (day, n) => {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + n);
  return localDay(d);
};
const nice = (day) => new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export default function Attendance() {
  const { business, role } = useShell();
  const school = hasModule(business, "school.classes");
  const words = peopleWords(business?.business_type);
  const today = localDay();
  const [day, setDay] = useState(today);
  // The business loads after the first paint, so the starting tab follows it until someone picks one.
  const [picked, setTab] = useState(/** @type {string|null} */ (null));
  const tab = picked ?? (school ? "students" : "staff");
  const [cls, setCls] = useState("");
  const [people, setPeople] = useState([]);
  const [marks, setMarks] = useState({});
  const [userId, setUserId] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const loadPeople = useCallback(async () => {
    if (!business) return;
    const { data, error } = await supabase.from("people").select("id, kind, full_name, position, class_name, section, roll_no")
      .eq("business_id", business.id).eq("active", true).limit(3000);
    if (error) setMessage("Could not load people: " + error.message);
    else setPeople(data);
    setLoading(false);
  }, [business]);
  useEffect(() => {
    loadPeople();
  }, [loadPeople]);

  const loadMarks = useCallback(async () => {
    if (!business) return;
    const { data, error } = await supabase.from("attendance").select("person_id, status").eq("business_id", business.id).eq("day", day).limit(5000);
    if (error) return setMessage("Could not load attendance: " + error.message);
    setMarks(Object.fromEntries(data.map((r) => [r.person_id, r.status])));
  }, [business, day]);
  useEffect(() => {
    loadMarks();
  }, [loadMarks]);

  const kind = school && tab === "students" ? "student" : "staff";
  // One entry per class and section (Grade 5 A and Grade 5 B are separate lists).
  const classes = useMemo(() => {
    const seen = new Map();
    for (const p of people) if (p.kind === "student") seen.set(classKey(p.class_name, p.section), { name: p.class_name, section: p.section ?? "" });
    return [...seen.entries()].sort(([, a], [, b]) => classOrder(a.name, b.name) || a.section.localeCompare(b.section));
  }, [people]);
  useEffect(() => {
    if (kind === "student" && classes.length && !classes.some(([k]) => k === cls)) setCls(classes[0][0]);
  }, [kind, classes, cls]);
  const list = useMemo(() => {
    const l = people.filter((p) => p.kind === kind && (kind !== "student" || classKey(p.class_name, p.section) === cls));
    return kind === "student" ? l.sort(byRoll) : l.sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [people, kind, cls]);
  const counts = tally(list, marks);

  async function save(rows) {
    if (!userId) return;
    const before = marks;
    setMarks((m) => ({ ...m, ...Object.fromEntries(rows.map((r) => [r.id, r.status])) }));
    const { error } = await supabase.from("attendance").upsert(
      rows.map((r) => ({ business_id: business.id, person_id: r.id, day, status: r.status, marked_by: userId, marked_at: new Date().toISOString() })),
      { onConflict: "person_id,day" },
    );
    if (error) {
      setMarks(before);
      setMessage("Not saved: " + error.message);
    } else setMessage("");
  }
  async function mark(p, status) {
    setSavingId(p.id);
    await save([{ id: p.id, status }]);
    setSavingId(null);
  }
  async function allPresent() {
    const rows = list.filter((p) => !marks[p.id]).map((p) => ({ id: p.id, status: "present" }));
    if (rows.length) await save(rows);
  }

  if (!business) return null;
  const isAdmin = role === "owner" || role === "admin";
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6 pb-28">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Attendance</h1>
          <p className="text-sm text-slate-600">Tap to mark. Every tap is saved at once and can be changed later.</p>
        </div>
        <div className="glass flex items-center gap-1 rounded-xl p-1 text-sm">
          <button type="button" aria-label="Previous day" onClick={() => setDay((d) => shiftDay(d, -1))} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/70"><ChevronLeft className="h-4 w-4" /></button>
          <input type="date" aria-label="Day" value={day} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDay(e.target.value)} className="bg-transparent px-1 text-sm outline-none" />
          <button type="button" aria-label="Next day" disabled={day >= today} onClick={() => setDay((d) => shiftDay(d, 1))} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/70 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </header>
      <p className="text-sm font-medium text-slate-700">{day === today ? "Today, " : ""}{nice(day)}{formatBS(day) && <span className="text-slate-500"> · {formatBS(day)}</span>}</p>

      <div className="flex flex-wrap items-center gap-2">
        {school && (
          <div className="glass inline-flex rounded-xl p-1 text-sm" role="tablist">
            {[["students", words.student], ["staff", words.staff]].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => setTab(id)}
                className={"min-h-11 rounded-lg px-4 py-2 " + (tab === id ? "bg-forest-900 text-white" : "text-slate-700 hover:bg-white/60")}>{label}</button>
            ))}
          </div>
        )}
        {kind === "student" && classes.length > 0 && (
          <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Class" className="rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm">
            {classes.map(([k, c]) => <option key={k} value={k}>{classLabel(c) || "No class"}</option>)}
          </select>
        )}
      </div>

      {list.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {STATUSES.map((s) => <span key={s.id} className="rounded-full bg-white/80 px-3 py-1 shadow-sm">{s.label}: <b>{counts[s.id]}</b></span>)}
          <span className="rounded-full bg-white/80 px-3 py-1 shadow-sm">Not marked: <b>{counts.notMarked}</b></span>
          {counts.notMarked > 0 && (
            <button type="button" onClick={allPresent} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 font-semibold text-white">
              <CheckCheck className="h-3.5 w-3.5" /> Mark the rest present
            </button>
          )}
        </div>
      )}
      {message && <p className="text-sm text-red-600" role="alert">{message}</p>}

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : list.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">
          {kind === "student" ? "No students yet." : "No " + words.staff.toLowerCase() + " yet."}{" "}
          {isAdmin ? <Link to="/people" className="font-semibold underline">Add them on the People page.</Link> : "Ask the owner to add them."}
        </div>
      ) : (
        <ul className="glass divide-y divide-black/5 overflow-hidden rounded-2xl">
          {list.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              {kind === "student" && <span className="w-8 text-xs text-slate-500">{p.roll_no || "–"}</span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{p.full_name}</p>
                {kind === "staff" && p.position && <p className="truncate text-xs text-slate-500">{p.position}</p>}
              </div>
              <div className="flex gap-1" role="radiogroup" aria-label={"Attendance for " + p.full_name}>
                {STATUSES.map((s) => {
                  const on = marks[p.id] === s.id;
                  return (
                    <button key={s.id} type="button" role="radio" aria-checked={on} aria-label={s.label} title={s.label} disabled={savingId === p.id}
                      onClick={() => mark(p, s.id)}
                      className={"h-11 min-w-11 rounded-lg px-2 text-sm font-bold transition " + (on ? s.on : "bg-white text-slate-500 ring-1 ring-sage-200 hover:bg-sage-100")}>
                      {s.short}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
