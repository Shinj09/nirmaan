import Tabs from "../components/ui/Tabs.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { ListSkeleton } from "../components/ui/Skeleton.jsx";
import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { Plus, Printer, Trash2, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { localDay } from "../lib/people.js";
import { GRADE_SCALE, KINDS, TERMS, classLabel, cleanAssessment, gradeFor, readScore, reportCard, teachingOf, withRanks } from "../lib/school.js";
import { useSchool } from "../lib/useSchool.js";
import ListPhoto from "../components/school/ListPhoto.jsx";
import { MatchPhotoCheck } from "../components/school/PhotoChecks.jsx";
import { formatBoth, formatBS } from "../lib/bsDate.js";

// Homework, tests and exams with their marks, and report cards.
// Everyone on the team can see marks. Adding homework/tests/exams and entering marks is for owners and
// admins, the subject teacher, and the class teacher (the database enforces this; see migration 0015).

const field = "rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm";
const kindName = (k) => KINDS.find((x) => x.id === k)?.name ?? k;
const KIND_STYLE = { homework: "bg-blue-100 text-blue-800", test: "bg-amber-100 text-amber-800", exam: "bg-green-100 text-green-800" };

/** Supabase limits how long a URL can be, so long id lists are fetched in pieces. */
async function inChunks(ids, fetch) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await fetch(ids.slice(i, i + 100));
    if (error) return { error };
    out.push(...data);
  }
  return { data: out };
}

export default function Marks() {
  const { business, role } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const school = useSchool(business);
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState("enter");
  const [userId, setUserId] = useState(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  // The caller's own People entry, once an admin has linked their login on the People page.
  const me = useMemo(() => (userId ? school.people.find((p) => p.kind === "staff" && p.user_id === userId) ?? null : null), [school.people, userId]);
  const teaching = useMemo(() => teachingOf(me, school.classes, school.subjects), [me, school.classes, school.subjects]);
  const myClasses = school.classes.filter((c) => teaching.classIds.has(c.id));
  const otherClasses = school.classes.filter((c) => !teaching.classIds.has(c.id));
  const canEdit = (subject) => isAdmin || teaching.subjectIds.has(subject?.id);

  const cls = school.classes.find((c) => c.id === params.get("class")) ?? myClasses[0] ?? school.classes[0] ?? null;
  const pickClass = (id) => setParams({ class: id }, { replace: true });

  if (business && !hasModule(business, "school.marks")) {
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">Marks are for schools.</div></div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-5 sm:p-6 !pb-28">
      <PageHeader title="Marks"
          text={<>Homework, tests and exams for each subject, and report cards with Nepal letter grades.</>}>
        <Tabs label="Marks" items={[["enter", "Enter marks"], ["report", "Report cards"]]} value={tab} onChange={setTab} />
      </PageHeader>
      {school.error && <p className="text-sm text-red-600" role="alert">{school.error}</p>}
      {!isAdmin && userId && !school.loading && !me && (
        <p className="glass rounded-2xl p-4 text-sm text-slate-700" role="status">
          You can see marks, but to enter them the owner or an admin needs to link your login to your name on the People page.
        </p>
      )}

      {school.loading ? (
        <ListSkeleton />
      ) : school.classes.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">
          No classes yet. <Link to="/classes" className="font-semibold underline">Set up classes and subjects first.</Link>
        </div>
      ) : (
        <>
          <select value={cls?.id ?? ""} onChange={(e) => pickClass(e.target.value)} aria-label="Class" className={field}>
            {myClasses.length > 0 && !isAdmin ? (
              <>
                <optgroup label="My classes">{myClasses.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}</optgroup>
                {otherClasses.length > 0 && <optgroup label="Other classes (view only)">{otherClasses.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}</optgroup>}
              </>
            ) : school.classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
          </select>
          {tab === "enter"
            ? <EnterMarks key={cls.id} cls={cls} school={school} business={business} userId={userId} isAdmin={isAdmin} canEdit={canEdit} mine={teaching.subjectIds} linked={isAdmin || !!me} />
            : <ReportCards key={cls.id} cls={cls} school={school} business={business} />}
        </>
      )}
    </div>
  );
}

function EnterMarks({ cls, school, business, userId, isAdmin, canEdit, mine, linked }) {
  // The teacher's own subjects come first.
  const subjects = [...school.subjectsOf(cls)].sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)));
  const students = school.studentsOf(cls);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [list, setList] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!subjectId) return setList([]);
    const { data, error } = await supabase.from("assessments").select("id, subject_id, kind, title, term, held_on, full_marks, created_by")
      .eq("business_id", business.id).eq("subject_id", subjectId).order("held_on", { ascending: false }).limit(500);
    if (error) setMessage("Could not load: " + error.message);
    else setList(data);
  }, [business.id, subjectId]);
  useEffect(() => {
    load();
  }, [load]);

  if (subjects.length === 0) {
    return <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">{classLabel(cls)} has no subjects yet. <Link to="/classes" className="font-semibold underline">Add subjects on the Classes page.</Link></div>;
  }
  const open = list.find((a) => a.id === openId);
  const subject = subjects.find((s) => s.id === subjectId);
  const editable = canEdit(subject);
  const teacherName = subject?.teacher_id ? school.nameOf(subject.teacher_id) : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Subject">
        {subjects.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={s.id === subjectId} onClick={() => { setSubjectId(s.id); setOpenId(null); }}
            className={"min-h-11 rounded-full px-4 py-2 text-sm " + (s.id === subjectId ? "bg-forest-900 text-white" : "bg-white/70 text-slate-700 ring-1 ring-sage-200 hover:bg-white")}>
            {s.name}{!isAdmin && mine.has(s.id) && <span className="sr-only"> (yours)</span>}
            {!isAdmin && mine.has(s.id) && <span aria-hidden="true" className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />}
          </button>
        ))}
      </div>
      {message && <p className="text-sm text-red-600" role="alert">{message}</p>}
      {!editable && linked && (
        <p className="text-sm text-slate-600" role="status">
          View only. {teacherName ? teacherName + " teaches this subject" : "No teacher is set for this subject yet"}; they, the class teacher, or an admin can enter marks.
        </p>
      )}

      {open ? (
        <MarksGrid assessment={open} students={students} business={business} userId={userId} isAdmin={isAdmin} editable={editable}
          subject={subject?.name ?? ""} onBack={() => setOpenId(null)} onDeleted={() => { setOpenId(null); load(); }} />
      ) : (
        <>
          {!editable ? null : adding ? (
            <NewAssessment subjectId={subjectId} business={business} onCancel={() => setAdding(false)}
              onSaved={(id) => { setAdding(false); load().then(() => setOpenId(id)); }} />
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white">
              <Plus className="h-4 w-4" /> New homework, test or exam
            </button>
          )}
          {list.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing yet for this subject.</p>
          ) : (
            <ul className="glass divide-y divide-black/5 overflow-hidden rounded-2xl">
              {list.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => setOpenId(a.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-white/40">
                    <span className={"rounded-full px-2.5 py-0.5 text-xs font-semibold " + KIND_STYLE[a.kind]}>{kindName(a.kind)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.title}</span>
                    <span className="w-full text-xs text-slate-500 sm:w-auto">{a.term ? a.term + " · " : ""}{formatBoth(a.held_on)} · out of {Number(a.full_marks)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function NewAssessment({ subjectId, business, onCancel, onSaved }) {
  const [form, setForm] = useState({ kind: "exam", title: "", term: TERMS[0], held_on: localDay(), full_marks: "100" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  async function save(e) {
    e.preventDefault();
    const clean = cleanAssessment(form);
    if (clean.error) return setError(clean.error);
    setBusy(true);
    const { data, error: err } = await supabase.from("assessments")
      .insert({ ...clean.value, business_id: business.id, subject_id: subjectId }).select("id").single(); // created_by is filled in by the database
    setBusy(false);
    if (err) return setError("Could not save: " + err.message);
    onSaved(data.id);
  }
  return (
    <form onSubmit={save} className="glass-card grid gap-3 rounded-2xl p-4 sm:grid-cols-6">
      <label className="text-xs font-medium text-slate-600 sm:col-span-2">Type
        <select value={form.kind} onChange={set("kind")} className={field + " mt-1 block w-full"}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
      </label>
      <label className="text-xs font-medium text-slate-600 sm:col-span-4">Name
        <input value={form.title} onChange={set("title")} maxLength={80} placeholder="e.g. First terminal exam, Chapter 3 homework" className={field + " mt-1 block w-full"} autoFocus />
      </label>
      <label className="text-xs font-medium text-slate-600 sm:col-span-2">Term
        <input list="terms" value={form.term} onChange={set("term")} maxLength={40} className={field + " mt-1 block w-full"} />
        <datalist id="terms">{TERMS.map((t) => <option key={t} value={t} />)}</datalist>
      </label>
      <label className="text-xs font-medium text-slate-600 sm:col-span-2">Date
        <input type="date" value={form.held_on} onChange={set("held_on")} className={field + " mt-1 block w-full"} />
        {formatBS(form.held_on) && <span className="mt-1 block font-normal text-slate-500">{formatBS(form.held_on)} BS</span>}
      </label>
      <label className="text-xs font-medium text-slate-600 sm:col-span-2">Full marks
        <input inputMode="decimal" value={form.full_marks} onChange={set("full_marks")} className={field + " mt-1 block w-full"} />
      </label>
      {error && <p className="text-sm text-red-600 sm:col-span-6" role="alert">{error}</p>}
      <div className="flex gap-2 sm:col-span-6">
        <button disabled={busy} className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save and enter marks</button>
        <button type="button" onClick={onCancel} className="rounded-xl px-4 py-2 text-sm text-slate-600 hover:bg-white/60">Cancel</button>
      </div>
    </form>
  );
}

function MarksGrid({ assessment, students, business, userId, isAdmin, editable, subject, onBack, onDeleted }) {
  const { role } = useShell();
  const full = Number(assessment.full_marks);
  const [saved, setSaved] = useState({}); // person_id -> text as stored
  const [draft, setDraft] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("marks").select("person_id, score, absent").eq("assessment_id", assessment.id).limit(3000);
    if (error) return setMessage("Could not load marks: " + error.message);
    const texts = Object.fromEntries(data.map((m) => [m.person_id, m.absent ? "A" : String(Number(m.score))]));
    setSaved(texts);
    setDraft(texts);
  }, [assessment.id]);
  useEffect(() => {
    load();
  }, [load]);

  const checked = useMemo(() => Object.fromEntries(students.map((s) => [s.id, readScore(draft[s.id], full)])), [students, draft, full]);
  const changed = students.filter((s) => (draft[s.id] ?? "") !== (saved[s.id] ?? ""));
  const errors = changed.filter((s) => checked[s.id].error);
  const scores = students.map((s) => checked[s.id].score).filter((n) => n !== undefined);
  const avg = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;

  async function save() {
    if (errors.length) return setMessage("Fix the marks shown in red first.");
    const cleared = changed.filter((s) => checked[s.id].empty);
    if (cleared.length && !isAdmin) return setMessage("Only the owner or an admin can clear a mark. Type a new score instead.");
    setBusy(true);
    setMessage("");
    const now = new Date().toISOString();
    const rows = changed.filter((s) => !checked[s.id].empty).map((s) => ({
      business_id: business.id, assessment_id: assessment.id, person_id: s.id,
      score: checked[s.id].absent ? null : checked[s.id].score, absent: !!checked[s.id].absent, entered_by: userId, entered_at: now,
    }));
    let error = null;
    if (rows.length) ({ error } = await supabase.from("marks").upsert(rows, { onConflict: "assessment_id,person_id" }));
    if (!error && cleared.length) ({ error } = await supabase.from("marks").delete().eq("assessment_id", assessment.id).in("person_id", cleared.map((s) => s.id)));
    setBusy(false);
    if (error) return setMessage("Could not save: " + error.message);
    setMessage(`Saved ${changed.length} mark${changed.length === 1 ? "" : "s"}.`);
    load();
  }

  async function remove() {
    if (!window.confirm(`Delete "${assessment.title}" and all its marks? This cannot be undone.`)) return;
    const { error } = await supabase.from("assessments").delete().eq("id", assessment.id).select("id").single();
    if (error) return setMessage(error.code === "PGRST116" ? "Only this subject's teachers, or an admin, can delete it." : "Could not delete: " + error.message);
    onDeleted();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onBack} className="text-sm font-semibold text-forest-700 underline">← Back to the list</button>
        <span className="ml-auto text-xs text-slate-500">Type a score, or A for absent. Grades follow the Nepal letter grade scale.</span>
      </div>
      <div className="glass-card rounded-2xl p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{assessment.title}</h2>
            <p className="text-xs text-slate-500">{kindName(assessment.kind)}{assessment.term ? " · " + assessment.term : ""} · {formatBoth(assessment.held_on)} · full marks {full}</p>
          </div>
          {editable && (
            <button type="button" onClick={remove} aria-label="Delete this" className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-600">{students.filter((s) => checked[s.id].score !== undefined || checked[s.id].absent).length} of {students.length} marked{avg !== null ? ` · class average ${avg} (${gradeFor((avg / full) * 100).grade})` : ""}</p>
      </div>

      {editable && students.length > 0 && (
        <ListPhoto business={business} role={role} list="marks" label="Fill in from a photo" wanted={"Subject: " + subject + ". Test: " + assessment.title + ". Full marks: " + full}>
          {({ page, done }) => (
            <MatchPhotoCheck page={page} students={students} full={full} current={draft} verb="Fill in"
              onUse={(rows) => {
                setDraft((d) => ({ ...d, ...Object.fromEntries(rows.map((r) => [r.id, r.value])) }));
                done("Filled in below. Look once more, then press Save.");
                return "";
              }} />
          )}
        </ListPhoto>
      )}
      {students.length === 0 ? (
        <p className="glass rounded-2xl p-6 text-center text-sm text-slate-600">No students in this class yet. Add them on the People page.</p>
      ) : (
        <ul className="glass divide-y divide-black/5 overflow-hidden rounded-2xl">
          {students.map((s) => {
            const c = checked[s.id];
            const g = c.score !== undefined ? gradeFor((c.score / full) * 100) : null;
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2">
                <span className="w-8 text-xs text-slate-500">{s.roll_no || "–"}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.full_name}</span>
                {c.error && <span className="hidden text-xs text-red-600 sm:inline">{c.error}</span>}
                <span className="w-9 text-center text-xs font-bold text-slate-600">{c.absent ? "Abs" : g?.grade ?? ""}</span>
                <input aria-label={"Marks for " + s.full_name} inputMode="decimal" value={draft[s.id] ?? ""} maxLength={7} readOnly={!editable}
                  onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                  className={"min-h-11 w-20 rounded-lg border bg-white px-2 py-2 text-right text-sm read-only:bg-slate-50 read-only:text-slate-600 " + (c.error ? "border-red-400" : "border-sage-300")} />
                <span className="w-10 text-xs text-slate-500">/ {full}</span>
              </li>
            );
          })}
        </ul>
      )}
      {editable && <div className="sticky bottom-[calc(var(--shell-bottom,0px)+1rem)] flex items-center gap-3">
        <button type="button" disabled={busy || !userId || changed.length === 0} onClick={save}
          className="rounded-xl bg-forest-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg disabled:opacity-40">
          {busy ? "Saving..." : changed.length ? `Save ${changed.length} change${changed.length === 1 ? "" : "s"}` : "All saved"}
        </button>
        {message && <p className={"text-sm " + (message.startsWith("Saved") ? "text-green-700" : "text-red-600")} role="status">{message}</p>}
      </div>}
    </div>
  );
}

function ReportCards({ cls, school, business }) {
  const subjects = school.subjectsOf(cls);
  const students = school.studentsOf(cls);
  const [assessments, setAssessments] = useState([]);
  const [marks, setMarks] = useState([]);
  const [term, setTerm] = useState("");
  const [kinds, setKinds] = useState(["exam"]);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const a = await inChunks(subjects.map((s) => s.id), (ids) =>
        supabase.from("assessments").select("id, subject_id, kind, term, full_marks").eq("business_id", business.id).in("subject_id", ids).limit(10000));
      if (a.error) return live && setError("Could not load: " + a.error.message);
      const m = await inChunks(a.data.map((x) => x.id), (ids) =>
        supabase.from("marks").select("assessment_id, person_id, score, absent").eq("business_id", business.id).in("assessment_id", ids).limit(50000));
      if (!live) return;
      if (m.error) return setError("Could not load marks: " + m.error.message);
      setAssessments(a.data);
      setMarks(m.data);
      setTerm((t) => t || (a.data.find((x) => x.kind === "exam")?.term ?? ""));
    })();
    return () => {
      live = false;
    };
    // subjects is rebuilt every render; its ids are what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business.id, subjects.map((s) => s.id).join()]);

  const terms = useMemo(() => [...new Set(assessments.map((a) => a.term).filter(Boolean))], [assessments]);
  const cards = useMemo(() => withRanks(reportCard({ students, subjects, assessments, marks, term, kinds })), [students, subjects, assessments, marks, term, kinds]);
  const toggle = (k) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Term" className={field}>
          <option value="">All terms</option>
          {terms.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <span className="text-slate-600">Count:</span>
        {KINDS.map((k) => (
          <label key={k.id} className="inline-flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={kinds.includes(k.id)} onChange={() => toggle(k.id)} /> {k.name}
          </label>
        ))}
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

      {students.length === 0 || subjects.length === 0 ? (
        <p className="glass rounded-2xl p-6 text-center text-sm text-slate-600">This class needs students and subjects first.</p>
      ) : (
        <div className="glass overflow-x-auto rounded-2xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="px-3 py-2">Roll</th><th className="px-3 py-2">Student</th>
                {subjects.map((s) => <th key={s.id} className="px-2 py-2 text-center">{s.name}</th>)}
                <th className="px-3 py-2 text-center">GPA</th><th className="px-3 py-2 text-center">Rank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {cards.map((c) => (
                <tr key={c.student.id} onClick={() => setShown(c)} className="cursor-pointer hover:bg-white/40">
                  <td className="px-3 py-2 text-xs text-slate-500">{c.student.roll_no || "–"}</td>
                  <td className="px-3 py-2 font-medium"><button type="button" className="text-left underline-offset-2 hover:underline">{c.student.full_name}</button></td>
                  {c.rows.map((r) => (
                    <td key={r.subject.id} title={r.percent !== null ? `${r.score}/${r.full} (${r.percent}%)` : "No marks yet"}
                      className={"px-2 py-2 text-center " + (r.grade?.grade === "NG" ? "font-bold text-red-600" : "")}>{r.grade?.grade ?? "–"}</td>
                  ))}
                  <td className="px-3 py-2 text-center font-semibold">{c.gpa?.toFixed(2) ?? "–"}</td>
                  <td className="px-3 py-2 text-center">{c.rank ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-500">
        A subject's grade uses all the chosen marks added together. GPA is the plain average of subject grade points (every subject counts the same;
        official NEB results weight subjects by credit hours). Absent counts as 0. Check the scale against your school's own rules.
      </p>
      {shown && <ReportCardSheet card={shown} cls={cls} business={business} term={term} kinds={kinds} onClose={() => setShown(null)} />}
    </div>
  );
}

function ReportCardSheet({ card, cls, business, term, kinds, onClose }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={"Report card for " + card.student.full_name} onClick={onClose}>
      <div className="light-zone print-area max-h-full w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-center">
            <p className="text-lg font-bold">{business.name}</p>
            <p className="text-sm text-slate-600">Progress report{term ? " · " + term : ""}</p>
          </div>
          <div className="flex gap-1 print:hidden">
            <button type="button" onClick={() => window.print()} aria-label="Print" className="rounded-lg p-2 hover:bg-slate-100"><Printer className="h-4 w-4" /></button>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-slate-500">Student</dt><dd className="font-medium">{card.student.full_name}</dd>
          <dt className="text-slate-500">Class</dt><dd>{classLabel(cls)}</dd>
          <dt className="text-slate-500">Roll no.</dt><dd>{card.student.roll_no || "–"}</dd>
          <dt className="text-slate-500">Counted</dt><dd>{kinds.map(kindName).join(", ") || "Nothing"}</dd>
        </dl>
        <table className="mt-4 w-full border-collapse text-sm">
          <thead><tr className="border-b border-slate-300 text-left text-xs text-slate-500"><th className="py-1.5">Subject</th><th className="text-right">Marks</th><th className="text-right">%</th><th className="text-center">Grade</th><th className="text-right">GP</th></tr></thead>
          <tbody>
            {card.rows.map((r) => (
              <tr key={r.subject.id} className="border-b border-slate-100">
                <td className="py-1.5">{r.subject.name}</td>
                <td className="text-right">{r.score !== null ? `${r.score}/${r.full}` : "–"}</td>
                <td className="text-right">{r.percent ?? "–"}</td>
                <td className="text-center font-semibold">{r.grade?.grade ?? "–"}</td>
                <td className="text-right">{r.grade ? r.grade.point.toFixed(1) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm"><b>GPA: {card.gpa?.toFixed(2) ?? "–"}</b>{card.rank ? ` · Rank ${card.rank}` : ""}</p>
        {card.notGraded.length > 0 && <p className="mt-1 text-sm text-red-600">Not graded (below 35%) in: {card.notGraded.join(", ")}</p>}
        {card.missing > 0 && <p className="mt-1 text-xs text-slate-500">{card.missing} subject{card.missing > 1 ? "s have" : " has"} no marks yet.</p>}
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          {GRADE_SCALE.map((g) => (g.grade === "NG" ? "NG below 35%" : `${g.grade} ${g.min}%+ (${g.point.toFixed(1)})`)).join(" · ")}
        </p>
        <div className="mt-8 hidden grid-cols-2 gap-8 text-center text-xs text-slate-500 print:grid">
          <p className="border-t border-slate-400 pt-1">Class teacher</p><p className="border-t border-slate-400 pt-1">Principal</p>
        </div>
      </div>
    </div>
  );
}
