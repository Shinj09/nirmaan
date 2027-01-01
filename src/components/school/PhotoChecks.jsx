import { useMemo, useState } from "react";
import { supabase } from "../../lib/supabase.js";
import { SCHOOL_CLASSES, STATUSES, cleanPerson } from "../../lib/people.js";
import { checkPeople, checkTeaching, markProblem, matchStudents, peopleRows, teachingRows } from "../../lib/schoolPhotos.js";
import { saveTeaching } from "../../lib/schoolPhotoApi.js";

// The lists a person checks after a photo was read. Only ticked lines are used, and only after the button is pressed.

const cell = "min-h-10 min-w-0 rounded-lg border border-sage-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-forest-700";

/** One line: a tick, its fields, and what to look at. */
function Line({ name, on, onTick, why = "", note = "", error = "", children }) {
  return (
    <li className={"flex items-start gap-2 rounded-xl border border-sage-200 bg-white/70 p-2 " + (on ? "" : "opacity-70")}>
      <label className="grid h-10 w-8 shrink-0 place-items-center">
        <input type="checkbox" checked={on} onChange={(e) => onTick(e.target.checked)} aria-label={"Use " + (name || "this line")} className="h-4 w-4 accent-forest-800" />
      </label>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">{children}</div>
        {note && <p className="mt-1 text-xs text-slate-600">{note}</p>}
        {why && <p className="mt-1 text-xs font-medium text-amber-800">{why}</p>}
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    </li>
  );
}

function Foot({ count, errors, busy, problem, label, onSave }) {
  return (
    <div className="space-y-2">
      {errors > 0 && <p className="text-sm text-red-600">{errors === 1 ? "1 ticked line needs" : errors + " ticked lines need"} a fix first.</p>}
      {problem && <p role="alert" className="text-sm text-red-600">{problem}</p>}
      <button type="button" disabled={busy || count === 0 || errors > 0} onClick={onSave}
        className="min-h-11 rounded-xl bg-forest-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Saving..." : label}</button>
    </div>
  );
}

/** Students or staff: each ticked line becomes its own person in the list. */
export function PeoplePhotoCheck({ kind, page, business, people, onSaved }) {
  const known = useMemo(() => [...new Set(people.filter((p) => p.kind === "student" && p.class_name).map((p) => p.class_name))], [people]);
  const [rows, setRows] = useState(() => peopleRows(kind, page, known));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const shown = checkPeople(kind, rows, people);
  const chosen = shown.filter((r) => r.on);
  const student = kind === "student";
  const set = (key, changes) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  const all = (field, value) => setRows((l) => l.map((r) => ({ ...r, [field]: value })));
  const box = (r, field, label, width, max) => (
    <input aria-label={label + " of " + (r.full_name || "line " + (r.key + 1))} placeholder={label} className={cell + " " + width} maxLength={max}
      list={field === "class_name" ? "photo-classes" : undefined} value={r[field] ?? ""} onChange={(e) => set(r.key, { [field]: e.target.value })} />
  );

  async function save() {
    setBusy(true);
    setProblem("");
    const { error } = await supabase.from("people").insert(chosen.map((r) => ({ ...cleanPerson(r, kind).row, business_id: business.id })));
    setBusy(false);
    if (error) return setProblem("Not saved: " + error.message);
    onSaved("Added " + chosen.length + (student ? " student" + (chosen.length === 1 ? "." : "s.") : chosen.length === 1 ? " person." : " people."));
  }
  return (
    <>
      {student && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-sage-100/60 p-3 text-xs font-medium text-slate-600">
          <label>Class for every line<input list="photo-classes" maxLength={40} className={cell + " mt-1 block w-36"} placeholder="e.g. Grade 5" onChange={(e) => all("class_name", e.target.value)} /></label>
          <label>Section<input maxLength={10} className={cell + " mt-1 block w-20"} placeholder="A" onChange={(e) => all("section", e.target.value)} /></label>
          <datalist id="photo-classes">{[...new Set([...known, ...SCHOOL_CLASSES])].map((c) => <option key={c} value={c} />)}</datalist>
        </div>
      )}
      <ul className="space-y-2">
        {shown.map((r) => (
          <Line key={r.key} name={r.full_name} on={r.on} onTick={(ticked) => set(r.key, { ticked })} why={r.why} error={r.error}>
            {student && box(r, "roll_no", "Roll", "w-16", 10)}
            {box(r, "full_name", "Name", "flex-1 basis-40", 100)}
            {student ? <>{box(r, "class_name", "Class", "w-28", 40)}{box(r, "section", "Section", "w-20", 10)}{box(r, "guardian_name", "Guardian", "flex-1 basis-36", 100)}{box(r, "guardian_phone", "Guardian's phone", "w-36", 20)}</>
              : <>{box(r, "position", "Position", "flex-1 basis-32", 60)}{box(r, "phone", "Phone", "w-36", 20)}</>}
          </Line>
        ))}
      </ul>
      <Foot count={chosen.length} errors={chosen.filter((r) => r.error).length} busy={busy} problem={problem} onSave={save}
        label={"Add " + chosen.length + (student ? " student" + (chosen.length === 1 ? "" : "s") : chosen.length === 1 ? " person" : " people")} />
    </>
  );
}

/**
 * Marks or attendance: each line is matched with a student of this class.
 * @param {{ page: any, students: any[], full?: number, current: Record<string, string>, onUse: (rows: { id: string, value: string }[]) => Promise<string>|string, verb: string }} props
 *   full: the full marks, for marks; without it the lines are attendance. current: what is there now. onUse gives back a problem, or "".
 */
export function MatchPhotoCheck({ page, students, full, current, onUse, verb }) {
  const [rows, setRows] = useState(() => {
    const found = matchStudents(page.rows, students);
    return page.rows.map((r, i) => ({ key: i, name: r.name, roll: r.roll, value: full ? r.mark : r.status, ticked: /** @type {boolean|null} */ (null), ...found[i] }));
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (key, changes) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  const word = (v) => (full ? v : STATUSES.find((s) => s.id === v)?.label ?? v);
  const shown = rows.map((r) => {
    const now = r.id ? current[r.id] ?? "" : "";
    const same = now !== "" && now === r.value;
    const on = r.ticked ?? (r.sure && r.value !== "" && !same);
    const twice = on && r.id && rows.some((o) => o.key !== r.key && o.id === r.id && (o.ticked ?? o.sure));
    const error = !on ? "" : !r.id ? "Choose the student." : twice ? "This student is chosen twice." : full ? markProblem(r.value, full) : r.value ? "" : "Choose the attendance.";
    const note = same ? "Already saved like this." : now !== "" ? "Now " + word(now) + "; this replaces it." : r.value === "" && !r.why ? "Empty on the photo." : "";
    return { ...r, on, error, note };
  });
  const chosen = shown.filter((r) => r.on);
  const left = students.filter((s) => !rows.some((r) => r.id === s.id));

  async function use() {
    setBusy(true);
    setProblem("");
    const error = await onUse(chosen.map((r) => ({ id: r.id, value: r.value.trim() })));
    if (!error) return; // the list closes
    setBusy(false);
    setProblem(error);
  }
  return (
    <>
      {full && page.fullMarks && page.fullMarks !== full && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-slate-900">The photo says full marks {page.fullMarks}, but this test is out of {full}. Check that it is the right page.</p>
      )}
      <ul className="space-y-2">
        {shown.map((r) => (
          <Line key={r.key} name={r.name || "roll " + r.roll} on={r.on} onTick={(ticked) => set(r.key, { ticked })} why={r.why} note={r.note} error={r.error}>
            <span className="min-w-0 flex-1 basis-36 truncate text-sm">{r.roll && <span className="text-slate-500">{r.roll}. </span>}{r.name || "No name on the photo"}</span>
            <select aria-label={"Student for " + (r.name || "roll " + r.roll)} value={r.id} onChange={(e) => set(r.key, { id: e.target.value, why: "", ticked: e.target.value !== "" })} className={cell + " flex-1 basis-40"}>
              <option value="">Not in this list</option>
              {students.map((s) => <option key={s.id} value={s.id}>{(s.roll_no ? s.roll_no + ". " : "") + s.full_name}</option>)}
            </select>
            {full ? (
              <input aria-label={"Mark for " + (r.name || "roll " + r.roll)} inputMode="decimal" maxLength={7} value={r.value} onChange={(e) => set(r.key, { value: e.target.value })} className={cell + " w-20 text-right"} />
            ) : (
              <select aria-label={"Attendance of " + (r.name || "roll " + r.roll)} value={r.value} onChange={(e) => set(r.key, { value: e.target.value })} className={cell + " w-28"}>
                <option value="">Empty</option>
                {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            )}
          </Line>
        ))}
      </ul>
      {left.length > 0 && <p className="text-xs text-slate-600">Not found on the photo ({left.length}): {left.slice(0, 12).map((s) => s.full_name).join(", ")}{left.length > 12 ? " and " + (left.length - 12) + " more" : ""}.</p>}
      <Foot count={chosen.length} errors={chosen.filter((r) => r.error).length} busy={busy} problem={problem} onSave={use} label={verb + " " + chosen.length + " line" + (chosen.length === 1 ? "" : "s")} />
    </>
  );
}

/** A routine or teacher list: classes, subjects and who teaches them. */
export function TeachingPhotoCheck({ page, business, school, onSaved }) {
  const [rows, setRows] = useState(() => teachingRows(page, school.classes));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const shown = checkTeaching(rows, school);
  const chosen = shown.filter((r) => r.on);
  const set = (key, changes) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  const box = (r, field, label, width, max, list) => (
    <input aria-label={label + ", line " + (r.key + 1)} placeholder={label} className={cell + " " + width} maxLength={max} list={list} value={r[field]} onChange={(e) => set(r.key, { [field]: e.target.value })} />
  );
  async function save() {
    setBusy(true);
    setProblem("");
    const error = await saveTeaching(business.id, chosen);
    await school.reload(); // also after a problem: what was saved already is then not added again
    setBusy(false);
    if (error) return setProblem("Not everything was saved: " + error + " Press the button again for the rest.");
    onSaved("Saved " + chosen.length + (chosen.length === 1 ? " subject." : " subjects."));
  }
  if (rows.length === 0) return <p className="text-sm text-slate-700">I found names, but no classes and subjects. Use this photo on the People page to add the teachers.</p>;
  return (
    <>
      <datalist id="photo-teachers">{school.teachers.map((t) => <option key={t.id} value={t.full_name} />)}</datalist>
      <ul className="space-y-2">
        {shown.map((r) => (
          <Line key={r.key} name={r.label + " " + r.subject} on={r.on} onTick={(ticked) => set(r.key, { ticked })} why={r.why} note={r.note} error={r.error}>
            {box(r, "class_name", "Class", "w-28", 40)}{box(r, "section", "Section", "w-20", 10)}
            {box(r, "subject", "Subject", "flex-1 basis-32", 60)}{box(r, "teacher", "Teacher", "flex-1 basis-40", 100, "photo-teachers")}
          </Line>
        ))}
      </ul>
      <Foot count={chosen.length} errors={chosen.filter((r) => r.error).length} busy={busy} problem={problem} onSave={save} label={"Save " + chosen.length + (chosen.length === 1 ? " subject" : " subjects")} />
    </>
  );
}
