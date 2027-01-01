// What the app does with a photographed school list once the AI has copied it: compares it with the school's own records,
// on this device, and says which lines a person should look at. Nothing here saves anything.
import { cleanPerson } from "./people.js";
import { classKey, classLabel, readScore } from "./school.js";

/** @typedef {{ id: string, full_name: string, roll_no?: string }} Student */

const asciiDigits = (/** @type {unknown} */ v) => String(v ?? "").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
const CLASS_RE = new RegExp("^(?:(?:class|grade|std\\.?|standard|कक्षा)\\s*[-:.]?\\s*)?(\\d{1,2}|" + [...ROMAN].sort((a, b) => b.length - a.length).join("|") + ")(?:st|nd|rd|th)?[\\s\\-'\"(]*([a-z]|[क-ह])?['\")]*$", "i");

/** "५", "Class V" and "Grade 5" are all class 5. Null when the text is no numbered class. */
function classNumber(/** @type {string} */ text) {
  const m = CLASS_RE.exec(asciiDigits(text).trim());
  if (!m) return null;
  const n = /^\d/.test(m[1]) ? Number(m[1]) : ROMAN.indexOf(m[1].toLowerCase()) + 1;
  return n >= 1 && n <= 12 ? { n, section: (m[2] ?? "").toUpperCase() } : null;
}

/**
 * The class as this school writes it. "5A" becomes Grade 5, section A, or Class 5 when the school already uses that name.
 * @param {string} text @param {string} [section] @param {string[]} [known] class names the school already uses
 */
export function tidyClass(text, section = "", known = []) {
  const plain = String(text ?? "").replace(/\s+/g, " ").trim();
  const sec = String(section ?? "").trim().replace(/^(?:section|sec\.?)\s*/i, "").replace(/^['"(]+|['")]+$/g, "").slice(0, 10);
  const same = known.find((k) => k.toLowerCase() === plain.toLowerCase());
  if (same) return { class_name: same, section: sec };
  const read = classNumber(plain);
  if (!read) return { class_name: plain.slice(0, 40), section: sec };
  return { class_name: known.find((k) => classNumber(k)?.n === read.n && !classNumber(k)?.section) ?? "Grade " + read.n, section: sec || read.section };
}

/** A name without titles, marks and capitals, for comparing. */
export function plainName(/** @type {unknown} */ name) {
  return String(name ?? "").toLowerCase().normalize("NFC").replace(/[.,'’"()_-]/g, " ").split(/\s+/)
    .filter((w, i, all) => w && !(all.length > 1 && /^(mr|mrs|ms|miss|dr|sir|madam|mam|maam|श्री|सुश्री|श्रीमती|सर|मिस)$/.test(w))).join(" ");
}
const nepali = (/** @type {unknown} */ s) => /[\u0900-\u097f]/.test(String(s ?? ""));

/** Whether two names could be the same person: a shared word, or one small slip in spelling. */
export function alikeNames(/** @type {string} */ a, /** @type {string} */ b) {
  const x = plainName(a).split(" ");
  const y = plainName(b).split(" ");
  return x[0] !== "" && y[0] !== "" && (near(x[0], y[0]) || (x.length > 1 && y.length > 1 && x.join("") === y.join("")));
}
function near(/** @type {string} */ a, /** @type {string} */ b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.length === l.length ? a.slice(i + 1) === b.slice(i + 1) : s.slice(i) === l.slice(i + 1);
}

/**
 * Finds the student each line of a marks sheet or register belongs to. A line is ticked at the start only when that is clear.
 * @param {{ name: string, roll: string, unsure: boolean }[]} rows @param {Student[]} students
 * @returns {{ id: string, why: string, sure: boolean }[]}
 */
export function matchStudents(rows, students) {
  const roll = (/** @type {unknown} */ v) => asciiDigits(v).trim().replace(/^0+(?=\d)/, "").toLowerCase();
  const found = rows.map((r) => {
    const byName = r.name ? students.filter((s) => plainName(s.full_name) === plainName(r.name)) : [];
    const byRoll = r.roll ? students.filter((s) => s.roll_no && roll(s.roll_no) === roll(r.roll)) : [];
    const both = byName.find((s) => byRoll.includes(s));
    if (both) return { id: both.id, why: "", sure: true };
    if (byName.length === 1) return { id: byName[0].id, why: r.roll && byName[0].roll_no ? "The roll number is different: " + r.roll + " on the photo, " + byName[0].roll_no + " in your list." : "", sure: !(r.roll && byName[0].roll_no) };
    if (byRoll.length === 1 && byName.length === 0) {
      const s = byRoll[0];
      if (!r.name) return { id: s.id, why: "Found by roll number only.", sure: true };
      if (nepali(r.name) !== nepali(s.full_name)) return { id: s.id, why: "Found by roll number. Check that the names match.", sure: true };
      if (alikeNames(r.name, s.full_name)) return { id: s.id, why: "Found by roll number. The name is written a little differently.", sure: true };
      return { id: s.id, why: "This roll number has a different name in your list.", sure: false };
    }
    const close = r.name ? students.filter((s) => alikeNames(r.name, s.full_name)) : [];
    if (byName.length === 0 && close.length === 1) return { id: close[0].id, why: "The closest name in your list.", sure: false };
    return { id: "", why: "Choose the student.", sure: false };
  });
  return found.map((f, i) => {
    if (f.id && found.some((g, j) => j !== i && g.id === f.id)) return { ...f, why: "Two lines point to this student.", sure: false };
    return rows[i].unsure && f.id ? { ...f, why: ("Hard to read. " + f.why).trim(), sure: false } : f;
  });
}

/** What is wrong with a mark for this test, or "". */
export function markProblem(/** @type {string} */ value, /** @type {number} */ full) {
  const r = readScore(value, full);
  return r.empty ? "Type the mark" : r.error ?? "";
}

/**
 * The lines of a photographed student or staff list as rows to check.
 * @param {"student"|"staff"} kind @param {any} page @param {string[]} known class names in use
 */
export function peopleRows(kind, page, known = []) {
  return page.rows.map((/** @type {any} */ r, /** @type {number} */ i) => ({
    key: i, ticked: /** @type {boolean|null} */ (null), unsure: r.unsure, full_name: r.name,
    ...(kind === "student"
      ? { roll_no: r.roll, ...(r.class ? tidyClass(r.class, r.section, known) : { class_name: "", section: r.section }), guardian_name: r.guardian, guardian_phone: r.phone }
      : { position: r.position, phone: r.phone }),
  }));
}

/**
 * Looks at every line again after each change. "error" must be fixed before saving, "why" only asks for a look.
 * A line without an answer from the person ("ticked" is null) is ticked only when nothing stands out.
 * @param {"student"|"staff"} kind @param {any[]} rows @param {any[]} people everyone in the school, also those who left
 */
export function checkPeople(kind, rows, people) {
  const same = people.filter((p) => p.kind === kind);
  const place = (/** @type {any} */ r) => classKey(r.class_name?.trim().toLowerCase(), r.section?.trim().toLowerCase());
  return rows.map((r, i) => {
    const name = plainName(r.full_name);
    const here = (/** @type {any} */ o) => kind === "staff" || place(o) === place(r);
    const twin = name && same.find((p) => plainName(p.full_name) === name && here(p));
    const rollTwin = kind === "student" && r.roll_no && same.find((p) => p.active && p.roll_no === r.roll_no.trim() && here(p));
    const before = name && rows.slice(0, i).some((o) => plainName(o.full_name) === name && here(o));
    const why = twin ? (twin.active === false ? "Was in your list and left. Open them in your list instead." : "Already in your list.")
      : before ? "Twice on the photo."
      : rollTwin ? "Roll " + r.roll_no + " is already " + rollTwin.full_name + "."
      : r.unsure ? "Hard to read. Check it, then tick it." : "";
    const on = r.ticked ?? why === "";
    return { ...r, why, on, error: on ? cleanPerson(r, kind).error ?? "" : "" };
  });
}

/**
 * A teacher list or class routine, as one row for each class and subject.
 * @param {any} page @param {{ name: string }[]} classes
 */
export function teachingRows(page, classes) {
  const known = [...new Set(classes.map((c) => c.name))];
  const seen = new Set();
  /** @type {{ key: number, ticked: boolean|null, unsure: boolean, class_name: string, section: string, subject: string, teacher: string }[]} */
  const rows = [];
  for (const r of page.rows) for (const t of r.teaches) {
    const row = { ticked: null, unsure: r.unsure, ...tidyClass(t.class, t.section, known), subject: t.subject, teacher: r.name };
    const id = [row.class_name, row.section, row.subject, plainName(row.teacher)].join("|").toLowerCase();
    if (!seen.has(id)) rows.push({ key: rows.length, ...row });
    seen.add(id);
  }
  return rows;
}

const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The staff member a written name means. Routines often have only the first name. */
export function findTeacher(/** @type {string} */ name, /** @type {{ id: string, full_name: string }[]} */ teachers) {
  const plain = plainName(name);
  if (!plain) return { teacher: null, count: 0, exact: true };
  let found = teachers.filter((t) => plainName(t.full_name) === plain);
  const exact = found.length > 0;
  if (!exact) found = teachers.filter((t) => plainName(t.full_name).startsWith(plain + " "));
  return { teacher: found.length === 1 ? found[0] : null, count: found.length, exact };
}

/**
 * @param {any[]} rows
 * @param {{ classes: any[], subjects: any[], teachers: any[] }} school
 */
export function checkTeaching(rows, { classes, subjects, teachers }) {
  return rows.map((r, i) => {
    const { teacher, count, exact } = findTeacher(r.teacher, teachers);
    const cls = classes.find((c) => same(c.name, r.class_name) && same(c.section, r.section)) ?? null;
    const subject = cls ? subjects.find((s) => s.class_id === cls.id && same(s.name, r.subject)) ?? null : null;
    const now = subject?.teacher_id ? teachers.find((t) => t.id === subject.teacher_id) : null;
    const nothing = subject && (!r.teacher.trim() || (teacher && subject.teacher_id === teacher.id));
    const before = rows.slice(0, i).some((o) => same(o.class_name, r.class_name) && same(o.section, r.section) && same(o.subject, r.subject));
    const isNew = [!cls && "new class", !subject && "new subject", r.teacher.trim() && count === 0 && "new teacher"].filter(Boolean).join(", ");
    const why = nothing ? "Already set up." : before ? "This class has the subject twice on the photo."
      : now && r.teacher.trim() ? "Taught by " + now.full_name + " now."
      : r.unsure ? "Hard to read. Check it, then tick it." : "";
    const on = r.ticked ?? why === "";
    const error = !on ? "" : !r.class_name.trim() ? "Write the class." : !r.subject.trim() ? "Write the subject."
      : count > 1 ? "More than one person has this name. Write the full name." : "";
    const note = [isNew && isNew[0].toUpperCase() + isNew.slice(1) + ".", teacher && !exact && "Means " + teacher.full_name + "."].filter(Boolean).join(" ");
    return { ...r, teacherId: teacher?.id ?? null, cls, found: subject, note, why, on, error, label: classLabel({ name: r.class_name, section: r.section }) };
  });
}
