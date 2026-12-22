import { toBS } from "./bsDate.js";

// Admissions: plain helpers for the public application form and the office's list. No database calls here.
// The database (migration 0020) checks every answer again; these only give friendly messages first.

export const STATUSES = [
  { id: "new", name: "New", tone: "info" },
  { id: "reviewing", name: "Reviewing", tone: "warn" },
  { id: "accepted", name: "Accepted", tone: "good" },
  { id: "waitlisted", name: "Waiting list", tone: "neutral" },
  { id: "declined", name: "Declined", tone: "bad" },
  { id: "enrolled", name: "Enrolled", tone: "good" },
];
export const statusInfo = (id) => STATUSES.find((s) => s.id === id) ?? STATUSES[0];

export const GENDERS = [
  { id: "", name: "Prefer not to say" },
  { id: "girl", name: "Girl" },
  { id: "boy", name: "Boy" },
  { id: "other", name: "Other" },
];

export const RELATIONS = ["Mother", "Father", "Guardian", "Grandparent", "Other"];

/** The public form's address for a school. */
export const applyPath = (slug) => `/s/${encodeURIComponent(slug)}/apply`;

const PHONE = /^[0-9+ -]{7,20}$/;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/**
 * Checks the public form before it is sent. Returns the cleaned answers, or the first problem in plain words.
 * @param {Record<string, string>} form
 * @param {{ classes?: string[], today: string }} opts
 * @returns {{ ok: true, value: Record<string, string> } | { ok: false, field: string, error: string }}
 */
export function checkApplication(form, { classes = [], today }) {
  const v = Object.fromEntries(
    ["student_name", "date_of_birth", "gender", "class_applied", "previous_school", "guardian_name", "relation", "phone", "email", "address", "message"]
      .map((k) => [k, String(form[k] ?? "").trim()]),
  );
  const fail = (field, error) => ({ ok: /** @type {const} */ (false), field, error });
  if (!v.student_name || v.student_name.length > 100) return fail("student_name", "Please enter the child's full name.");
  if (v.date_of_birth && (!/^\d{4}-\d{2}-\d{2}$/.test(v.date_of_birth) || v.date_of_birth > today)) return fail("date_of_birth", "Please check the date of birth.");
  if (!v.class_applied || v.class_applied.length > 40 || (classes.length > 0 && !classes.includes(v.class_applied))) {
    return fail("class_applied", "Please choose the class the child is applying for.");
  }
  if (!v.guardian_name || v.guardian_name.length > 100) return fail("guardian_name", "Please enter the parent's or guardian's name.");
  if (!PHONE.test(v.phone)) return fail("phone", "Please enter a phone number we can call, like 98XXXXXXXX.");
  if (v.email && (v.email.length > 100 || !EMAIL.test(v.email))) return fail("email", "Please check the email address.");
  if (v.previous_school.length > 120 || v.address.length > 200 || v.relation.length > 30) return fail("address", "Some answers are too long.");
  if (v.message.length > 1000) return fail("message", "The message can have up to 1000 letters.");
  return { ok: true, value: v };
}

/** Whole years between a birthday and a day (both "YYYY-MM-DD"), or null. */
export function ageOn(birthday, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(day ?? "")) return null;
  const [by, bm, bd] = birthday.split("-").map(Number);
  const [y, m, d] = day.split("-").map(Number);
  const age = y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
  return age >= 0 ? age : null;
}

/** The school year to offer: the Bikram Sambat year, or the next one from Falgun, when admissions for it usually start. */
export function defaultSession(today) {
  const bs = toBS(today);
  if (!bs) return "";
  return String(bs.month >= 11 ? bs.year + 1 : bs.year);
}

/** How many applications have each status. */
export function countByStatus(list) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s.id, 0]));
  for (const a of list) counts[a.status] = (counts[a.status] ?? 0) + 1;
  return counts;
}

/**
 * A database error in plain words for the office.
 * @param {{code?: string, message?: string} | null | undefined} error
 */
export function admissionError(error, fallback = "That did not work. Please try again.") {
  if (!error) return "";
  if (error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42P01") return "Admissions are not set up on this server yet.";
  if (error.code === "42501") return /row-level security|permission denied/i.test(error.message ?? "") ? "Only the owner or an admin can do this." : error.message ?? fallback;
  if (error.code === "22023") return error.message ?? fallback;
  return fallback;
}

/** Digits for a tel: link and a WhatsApp link, assuming a Nepali number when no country code is given. */
export function phoneLinks(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.length < 7) return null;
  const full = String(phone).trim().startsWith("+") ? digits : digits.length === 10 && digits.startsWith("9") ? "977" + digits : digits;
  return { tel: "tel:+" + full, whatsapp: "https://wa.me/" + full };
}
