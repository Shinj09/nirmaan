import PageHeader from "../components/ui/PageHeader.jsx";
import { ListSkeleton } from "../components/ui/Skeleton.jsx";
import { hasModule } from "../platform/registry.js";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { BookOpen, Plus, Trash2, Users, Wand2 } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { SCHOOL_CLASSES } from "../lib/people.js";
import { classKey, classLabel, usualSubjects } from "../lib/school.js";
import ListPhoto from "../components/school/ListPhoto.jsx";
import { TeachingPhotoCheck } from "../components/school/PhotoChecks.jsx";
import { useSchool } from "../lib/useSchool.js";

// Classes and their subjects. Owners and admins set them up and pick teachers;
// teachers see the same page without the editing controls.

const field = "rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm";

export default function Classes() {
  const { business, role } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const school = useSchool(business);
  const { classes, people, teachers, studentsOf, subjectsOf, nameOf, loading, reload } = school;
  const [form, setForm] = useState({ name: "Grade 1", section: "", teacher: "" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Classes that students are already in (from the People page) but that are not set up here yet.
  const missing = useMemo(() => {
    const have = new Set(classes.map((c) => classKey(c.name, c.section)));
    const seen = new Map();
    for (const p of people) {
      if (p.kind !== "student" || !p.class_name) continue;
      const k = classKey(p.class_name, p.section);
      if (!have.has(k)) seen.set(k, { name: p.class_name, section: p.section ?? "" });
    }
    return [...seen.values()];
  }, [classes, people]);

  async function run(work) {
    setBusy(true);
    setMessage("");
    const { error } = await work();
    setBusy(false);
    if (error) setMessage(error.code === "23505" ? "That already exists." : "Could not save: " + error.message);
    await reload();
    return !error;
  }

  const addClass = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setMessage("Pick or type a class name.");
    run(() => supabase.from("classes").insert({ business_id: business.id, name, section: form.section.trim(), class_teacher_id: form.teacher || null }))
      .then((ok) => ok && setForm((f) => ({ ...f, section: "", teacher: "" })));
  };
  const addMissing = () => run(() => supabase.from("classes").insert(missing.map((m) => ({ business_id: business.id, ...m }))));

  if (business && !hasModule(business, "school.classes")) {
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">Classes are for schools. Your business type can be changed in Settings.</div></div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-5 sm:p-6 !pb-28">
      <PageHeader title="Classes"
          text={<>Each class has its subjects and teachers. Students join a class from the People page.</>}>
        <Link to="/marks" className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white">Enter marks</Link>
      </PageHeader>

      {isAdmin && missing.length > 0 && (
        <div className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4 text-sm">
          <Wand2 className="h-5 w-5 text-amber-600" />
          <p className="min-w-0 flex-1">Your students are in {missing.length} class{missing.length > 1 ? "es" : ""} not set up yet: {missing.map(classLabel).join(", ")}.</p>
          <button type="button" disabled={busy} onClick={addMissing} className="rounded-xl bg-forest-900 px-4 py-2 font-semibold text-white disabled:opacity-50">Set them up</button>
        </div>
      )}

      {isAdmin && (
        <form onSubmit={addClass} className="glass-card flex flex-wrap items-end gap-3 rounded-2xl p-4">
          <label className="text-xs font-medium text-slate-600">Class
            <input list="class-names" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} className={field + " mt-1 block w-36"} />
            <datalist id="class-names">{SCHOOL_CLASSES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="text-xs font-medium text-slate-600">Section
            <input value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} maxLength={10} placeholder="A" className={field + " mt-1 block w-20"} />
          </label>
          <label className="text-xs font-medium text-slate-600">Class teacher
            <select value={form.teacher} onChange={(e) => setForm({ ...form, teacher: e.target.value })} className={field + " mt-1 block w-48"}>
              <option value="">Not chosen</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </label>
          <button disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus className="h-4 w-4" /> Add class</button>
        </form>
      )}
      {isAdmin && !loading && (
        <ListPhoto business={business} role={role} list="staff" label="Add teachers and subjects from a photo">
          {({ page, done }) => <TeachingPhotoCheck page={page} business={business} school={school} onSaved={done} />}
        </ListPhoto>
      )}
      {message && <p className="text-sm text-red-600" role="alert">{message}</p>}
      {school.error && <p className="text-sm text-red-600" role="alert">{school.error}</p>}

      {loading ? (
        <ListSkeleton />
      ) : classes.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">
          No classes yet. {isAdmin ? "Add your first class above." : "Ask the owner to set up classes."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((c) => (
            <ClassCard key={c.id} cls={c} isAdmin={isAdmin} busy={busy} run={run} business={business}
              students={studentsOf(c)} subjects={subjectsOf(c)} teachers={teachers} nameOf={nameOf} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClassCard({ cls, isAdmin, busy, run, business, students, subjects, teachers, nameOf }) {
  const [subject, setSubject] = useState("");
  const add = (names) =>
    run(() => supabase.from("subjects").insert(names.map((name) => ({ business_id: business.id, class_id: cls.id, name }))));
  const addOne = (e) => {
    e.preventDefault();
    const name = subject.trim();
    if (name) add([name]).then((ok) => ok && setSubject(""));
  };
  const remove = () => {
    if (!window.confirm(`Delete ${classLabel(cls)}? Its subjects and ALL their homework, tests, exams and marks will be deleted too. Students stay on the People page.`)) return;
    run(() => supabase.from("classes").delete().eq("id", cls.id));
  };
  const removeSubject = (s) => {
    if (!window.confirm(`Delete ${s.name} from ${classLabel(cls)}? All its homework, tests, exams and marks will be deleted too.`)) return;
    run(() => supabase.from("subjects").delete().eq("id", s.id));
  };
  const teacherSelect = (value, onChange, label) => (
    <select aria-label={label} value={value ?? ""} disabled={busy} onChange={(e) => onChange(e.target.value || null)}
      className="min-h-11 max-w-40 rounded-lg border border-sage-200 bg-white px-2 py-1 text-sm">
      <option value="">No teacher</option>
      {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
    </select>
  );

  return (
    <section className="glass-card space-y-3 rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800"><BookOpen className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{classLabel(cls)}</h2>
          <p className="flex items-center gap-1 text-xs text-slate-500"><Users className="h-3.5 w-3.5" /> {students.length} student{students.length === 1 ? "" : "s"}</p>
        </div>
        {isAdmin && <button type="button" aria-label={"Delete " + classLabel(cls)} onClick={remove} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-slate-600">Class teacher</span>
        {isAdmin
          ? teacherSelect(cls.class_teacher_id, (v) => run(() => supabase.from("classes").update({ class_teacher_id: v }).eq("id", cls.id)), "Class teacher of " + classLabel(cls))
          : <span className="font-medium">{nameOf(cls.class_teacher_id) || "Not chosen"}</span>}
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Subjects</p>
        {subjects.length === 0 ? (
          <p className="text-sm text-slate-500">No subjects yet.</p>
        ) : (
          <ul className="divide-y divide-black/5 rounded-xl bg-white/60">
            {subjects.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                {isAdmin
                  ? teacherSelect(s.teacher_id, (v) => run(() => supabase.from("subjects").update({ teacher_id: v }).eq("id", s.id)), "Teacher of " + s.name)
                  : <span className="text-xs text-slate-500">{nameOf(s.teacher_id)}</span>}
                {isAdmin && <button type="button" aria-label={"Delete " + s.name} onClick={() => removeSubject(s)} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
              </li>
            ))}
          </ul>
        )}
        {isAdmin && (
          <div className="mt-2 flex flex-wrap gap-2">
            <form onSubmit={addOne} className="flex flex-1 gap-2">
              <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={60} placeholder="Add a subject" aria-label={"New subject for " + classLabel(cls)} className={field + " min-w-0 flex-1 py-1.5"} />
              <button disabled={busy || !subject.trim()} className="rounded-xl bg-forest-900 px-3 text-sm font-semibold text-white disabled:opacity-40">Add</button>
            </form>
            {subjects.length === 0 && (
              <button type="button" disabled={busy} onClick={() => add(usualSubjects(cls.name))} className="rounded-xl border border-sage-300 px-3 py-1.5 text-sm hover:bg-white/60">Add usual subjects</button>
            )}
          </div>
        )}
      </div>
      <Link to={`/marks?class=${cls.id}`} className="inline-block text-sm font-semibold text-forest-700 underline">Marks and report cards →</Link>
    </section>
  );
}
