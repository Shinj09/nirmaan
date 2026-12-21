// Classes, subjects, homework/tests/exams, marks and report cards for schools.

/** Nepal letter grades for classes 1–12 (Letter Grading Directive 2078). Below 35% is NG (not graded). */
export const GRADE_SCALE = [
  { min: 90, grade: "A+", point: 4.0, words: "Outstanding" },
  { min: 80, grade: "A", point: 3.6, words: "Excellent" },
  { min: 70, grade: "B+", point: 3.2, words: "Very good" },
  { min: 60, grade: "B", point: 2.8, words: "Good" },
  { min: 50, grade: "C+", point: 2.4, words: "Satisfactory" },
  { min: 40, grade: "C", point: 2.0, words: "Acceptable" },
  { min: 35, grade: "D", point: 1.6, words: "Basic" },
  { min: 0, grade: "NG", point: 0, words: "Not graded" },
];

/** @param {number} percent */
export function gradeFor(percent) {
  if (!Number.isFinite(percent)) return null;
  return GRADE_SCALE.find((g) => percent >= g.min) ?? GRADE_SCALE[GRADE_SCALE.length - 1];
}

export const KINDS = [
  { id: "homework", name: "Homework" },
  { id: "test", name: "Test" },
  { id: "exam", name: "Exam" },
];

export const TERMS = ["First term", "Second term", "Third term", "Final"];

/** Subjects most Nepali schools teach, for the "Add usual subjects" button. */
export function usualSubjects(className) {
  const n = Number(/Grade (\d+)/.exec(className ?? "")?.[1] ?? 0);
  if (!n) return ["Nepali", "English", "Maths", "Drawing", "Rhymes and stories"];
  if (n <= 3) return ["Nepali", "English", "Maths", "Our Surroundings", "Local subject"];
  if (n <= 8) return ["Nepali", "English", "Maths", "Science", "Social Studies", "Health and PE", "Computer"];
  if (n <= 10) return ["Nepali", "English", "Maths", "Science", "Social Studies", "Optional Maths", "Computer"];
  return ["Nepali", "English", "Maths", "Physics", "Chemistry", "Biology"];
}

/** Turns a typed score into a number, "absent", or an error message. */
export function readScore(text, fullMarks) {
  const t = String(text ?? "").trim().toLowerCase();
  if (t === "") return { empty: true };
  if (t === "a" || t === "ab" || t === "abs" || t === "absent") return { absent: true };
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { error: "Type a number, or A for absent" };
  const score = Number(t);
  if (score > fullMarks) return { error: `More than full marks (${fullMarks})` };
  return { score };
}

/** Checks the "new homework/test/exam" form. */
export function cleanAssessment(form) {
  const title = String(form.title ?? "").trim();
  const full = Number(form.full_marks);
  if (!KINDS.some((k) => k.id === form.kind)) return { error: "Pick homework, test or exam." };
  if (!title) return { error: "Give it a name, for example First terminal exam." };
  if (title.length > 80) return { error: "The name is too long." };
  if (!Number.isFinite(full) || full <= 0 || full > 1000) return { error: "Full marks must be between 1 and 1000." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.held_on ?? "")) return { error: "Pick a date." };
  return {
    value: { kind: form.kind, title, term: String(form.term ?? "").trim().slice(0, 40), full_marks: full, held_on: form.held_on },
  };
}

/** The class key used to match students (people.class_name + people.section) to a class. */
export const classKey = (name, section) => `${name}|${section ?? ""}`;
export const classLabel = (c) => (c.section ? `${c.name} ${c.section}` : c.name);

/**
 * Report card numbers for one class.
 * For every student and subject: the marks they got over the full marks of the chosen
 * assessments they have a mark for (absent counts as 0). Assessments with no mark yet are left out.
 * GPA is the plain average of subject grade points (every subject counts the same).
 *
 * @param {{students:any[], subjects:any[], assessments:any[], marks:any[], term?:string, kinds?:string[]}} input
 */
export function reportCard({ students, subjects, assessments, marks, term = "", kinds = ["exam"] }) {
  const chosen = assessments.filter((a) => kinds.includes(a.kind) && (!term || a.term === term));
  const byId = new Map(chosen.map((a) => [a.id, a]));
  const got = new Map(); // `${student}|${subject}` -> { score, full }
  for (const m of marks) {
    const a = byId.get(m.assessment_id);
    if (!a) continue;
    const key = `${m.person_id}|${a.subject_id}`;
    const row = got.get(key) ?? { score: 0, full: 0 };
    row.score += m.absent ? 0 : Number(m.score);
    row.full += Number(a.full_marks);
    got.set(key, row);
  }
  return students.map((s) => {
    const rows = subjects.map((sub) => {
      const r = got.get(`${s.id}|${sub.id}`);
      if (!r || !r.full) return { subject: sub, score: null, full: null, percent: null, grade: null };
      const percent = Math.round((r.score / r.full) * 1000) / 10;
      return { subject: sub, score: r.score, full: r.full, percent, grade: gradeFor(percent) };
    });
    const graded = rows.filter((r) => r.grade);
    const gpa = graded.length ? Math.round((graded.reduce((t, r) => t + r.grade.point, 0) / graded.length) * 100) / 100 : null;
    return {
      student: s,
      rows,
      gpa,
      total: graded.reduce((t, r) => t + r.score, 0),
      full: graded.reduce((t, r) => t + r.full, 0),
      notGraded: graded.filter((r) => r.grade.grade === "NG").map((r) => r.subject.name),
      missing: rows.length - graded.length,
    };
  });
}

/** Ranks report-card rows by GPA, then total; students with no marks go last. Ties share a rank. */
export function withRanks(cards) {
  const sorted = [...cards].filter((c) => c.gpa !== null).sort((a, b) => b.gpa - a.gpa || b.total - a.total);
  const rank = new Map();
  sorted.forEach((c, i) => {
    const prev = sorted[i - 1];
    rank.set(c.student.id, prev && prev.gpa === c.gpa && prev.total === c.total ? rank.get(prev.student.id) : i + 1);
  });
  return cards.map((c) => ({ ...c, rank: rank.get(c.student.id) ?? null }));
}

/**
 * What a linked teacher teaches: subjects they teach, plus every subject of a class they are class
 * teacher of. Mirrors public.can_teach_subject in the database (which is what actually decides).
 * @param {{ id: string } | null | undefined} me the caller's People entry, or nothing if not linked
 * @param {{ id: string, class_teacher_id: string | null }[]} classes
 * @param {{ id: string, class_id: string, teacher_id: string | null }[]} subjects
 */
export function teachingOf(me, classes, subjects) {
  const subjectIds = new Set();
  const classIds = new Set();
  if (!me) return { subjectIds, classIds };
  const leads = new Set(classes.filter((c) => c.class_teacher_id === me.id).map((c) => c.id));
  for (const s of subjects) {
    if (s.teacher_id === me.id || leads.has(s.class_id)) {
      subjectIds.add(s.id);
      classIds.add(s.class_id);
    }
  }
  for (const id of leads) classIds.add(id);
  return { subjectIds, classIds };
}
