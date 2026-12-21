// Guardian portal helpers. The database (migration 0017) decides what a guardian may see;
// these only shape what it returns for display.
import { reportCard } from "./school.js";
import { cleanCode } from "./team.js";

/** What a guardian sees after entering a code, by the status redeem_guardian_code returns. */
export const REDEEM_TEXT = {
  not_found: "That code was not found. Check each letter, or ask the school for a new code.",
  used: "That code was already used or cancelled. Ask the school for a new one.",
  expired: "That code has expired. Ask the school for a new one.",
  full: "This student already has 4 guardians connected. Ask the school to remove one first.",
  too_many: "Too many wrong codes. Please wait an hour, then try again.",
};

/** A typed code, cleaned the same way as team invite codes: 10 letters/digits, no 0, O, 1 or I. */
export const cleanGuardianCode = cleanCode;

/** "ABCDEFGHJK" -> "ABCDE-FGHJK", easier to read out or copy by hand. */
export function showCode(code) {
  const c = String(code || "");
  return c.length === 10 ? c.slice(0, 5) + "-" + c.slice(5) : c;
}

/**
 * Turns child_marks rows into the shape reportCard() expects, and returns one child's card
 * (same numbers and Nepal letter grades the school sees).
 * @param {any[]} rows from child_marks
 * @param {{ term?: string, kinds?: string[] }} [opts]
 */
export function childCard(rows, { term = "", kinds = ["exam"] } = {}) {
  const subjects = [...new Map(rows.map((r) => [r.subject_id, { id: r.subject_id, name: r.subject_name }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const assessments = [...new Map(rows.map((r) => [r.assessment_id, {
    id: r.assessment_id, subject_id: r.subject_id, kind: r.kind, term: r.term, full_marks: r.full_marks,
  }])).values()];
  const marks = rows
    .filter((r) => r.absent || r.score !== null)
    .map((r) => ({ assessment_id: r.assessment_id, person_id: "child", score: r.score, absent: r.absent }));
  return reportCard({ students: [{ id: "child" }], subjects, assessments, marks, term, kinds })[0];
}

/** The terms that have at least one exam mark, in the school's usual order first. */
export function termsWithMarks(rows, order) {
  const have = new Set(rows.filter((r) => r.kind === "exam" && r.term).map((r) => r.term));
  return [...order.filter((t) => have.has(t)), ...[...have].filter((t) => !order.includes(t)).sort()];
}

/** Counts of each attendance status, plus how many school days were marked. */
export function attendanceCounts(rows) {
  const out = { present: 0, absent: 0, late: 0, leave: 0, days: 0 };
  for (const r of rows) {
    if (r.status in out) out[r.status] += 1;
    out.days += 1;
  }
  return out;
}
