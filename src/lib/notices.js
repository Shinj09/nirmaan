// Notices and the school calendar: checks before saving, and ordering for display.
// The database (migration 0016) decides who may post; these only give friendly messages first.

export const AUDIENCES = [
  { id: "school", name: "Whole school" },
  { id: "staff", name: "Staff room" },
  { id: "class", name: "One class" },
];
export const EVENT_KINDS = [
  { id: "holiday", name: "Holiday", style: "bg-rose-100 text-rose-800" },
  { id: "exam", name: "Exam", style: "bg-amber-100 text-amber-800" },
  { id: "event", name: "Event", style: "bg-sky-100 text-sky-800" },
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const t = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/**
 * @param {{ audience?: string, class_id?: string, title?: string, body?: string, pinned?: boolean, expires_on?: string }} form
 * @param {{ isAdmin: boolean, myClassIds: Set<string>, today: string }} who
 */
export function cleanNotice(form, { isAdmin, myClassIds, today }) {
  const title = t(form.title, 120).replace(/\s+/g, " ");
  if (!title) return { error: "Please write a title." };
  const body = t(form.body, 4000);
  const audience = AUDIENCES.some((a) => a.id === form.audience) ? form.audience : "school";
  if (!isAdmin && audience !== "class") return { error: "Class teachers can post to their own class only." };
  const class_id = audience === "class" ? form.class_id || "" : null;
  if (audience === "class" && !class_id) return { error: "Please choose the class." };
  if (audience === "class" && !isAdmin && !myClassIds.has(class_id)) return { error: "You can post only to the class you are class teacher of." };
  const expires_on = ISO_RE.test(form.expires_on ?? "") ? form.expires_on : null;
  if (expires_on && expires_on < today) return { error: "The 'show until' date has already passed." };
  return { value: { audience, class_id, title, body, pinned: isAdmin && !!form.pinned, expires_on } };
}

/**
 * Current notices first (pinned, then newest); expired ones only when asked for.
 * @template {{ pinned: boolean, created_at: string, expires_on: string | null }} N
 * @param {N[]} list @param {string} today @param {boolean} [showOld]
 * @returns {N[]}
 */
export function sortNotices(list, today, showOld = false) {
  return list
    .filter((n) => showOld || !n.expires_on || n.expires_on >= today)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created_at.localeCompare(a.created_at));
}

/** @param {{ kind?: string, title?: string, starts_on?: string, ends_on?: string, class_id?: string, notes?: string }} form */
export function cleanEvent(form) {
  const title = t(form.title, 120).replace(/\s+/g, " ");
  if (!title) return { error: "Please write a name, like Dashain holiday." };
  if (!ISO_RE.test(form.starts_on ?? "")) return { error: "Please choose the start date." };
  const ends_on = ISO_RE.test(form.ends_on ?? "") ? form.ends_on : form.starts_on;
  if (ends_on < form.starts_on) return { error: "The end date is before the start date." };
  const days = (Date.parse(ends_on) - Date.parse(form.starts_on)) / 864e5;
  if (days > 366) return { error: "An event can be at most one year long." };
  const kind = EVENT_KINDS.some((k) => k.id === form.kind) ? form.kind : "event";
  return { value: { kind, title, starts_on: form.starts_on, ends_on, class_id: form.class_id || null, notes: t(form.notes, 500) } };
}

/**
 * @template {{ starts_on: string, ends_on: string }} E
 * @param {E[]} events @param {string} iso
 * @returns {E[]}
 */
export const eventsOn = (events, iso) => events.filter((e) => e.starts_on <= iso && e.ends_on >= iso);
