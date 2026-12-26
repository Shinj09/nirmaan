// Words, job titles and checks for the People and Attendance pages.
import { industryFromType } from "../templates/industries.js";

const POSITIONS = {
  school: ["Principal", "Vice principal", "Coordinator", "Teacher", "Accountant", "Office staff", "Librarian", "Driver", "Helper"],
  food: ["Manager", "Head chef", "Cook", "Waiter", "Cashier", "Delivery rider", "Cleaner"],
  store: ["Manager", "Sales staff", "Cashier", "Store keeper", "Delivery rider", "Accountant"],
  consultancy: ["Director", "Counsellor", "Consultant", "Document officer", "Receptionist", "Accountant"],
  general: ["Manager", "Staff", "Receptionist", "Accountant", "Helper"],
};
// Salons, spas and clinics are "general" industries but have their own titles.
const BEAUTY = ["Manager", "Senior stylist", "Stylist", "Beautician", "Makeup artist", "Nail technician", "Receptionist", "Trainee"];
const CLOTHING = ["Manager", "Sales staff", "Designer", "Master tailor", "Tailor", "Cashier", "Store keeper", "Delivery rider"];

export function positionsFor(type) {
  if (/beauty|salon|spa|parlou?r|cosmetic|makeup/i.test(type ?? "")) return BEAUTY;
  if (/boutique|clothing|fashion|tailor/i.test(type ?? "")) return CLOTHING;
  return POSITIONS[industryFromType(type)] ?? POSITIONS.general;
}

export function isSchool(type) {
  return industryFromType(type) === "school";
}

/** Names for the two lists, by business. */
export function peopleWords(type) {
  return isSchool(type)
    ? { staff: "Teachers and staff", staffOne: "staff member", student: "Students", studentOne: "student" }
    : { staff: "Employees", staffOne: "employee", student: "", studentOne: "" };
}

export const SCHOOL_CLASSES = ["Playgroup", "Nursery", "LKG", "UKG", ...Array.from({ length: 12 }, (_, i) => "Grade " + (i + 1))];

// Sorts classes the way schools think of them: Playgroup, Nursery, LKG, UKG, Grade 1 ... Grade 12,
// then anything else alphabetically.
export function classOrder(a, b) {
  const rank = (c) => {
    const i = SCHOOL_CLASSES.findIndex((s) => s.toLowerCase() === c.trim().toLowerCase());
    if (i >= 0) return i;
    const m = /^(?:grade|class)\s*(\d{1,2})$/i.exec(c.trim());
    return m ? 3 + Number(m[1]) : 100;
  };
  return rank(a) - rank(b) || a.localeCompare(b);
}

export function byRoll(a, b) {
  const na = Number(a.roll_no);
  const nb = Number(b.roll_no);
  if (a.roll_no && b.roll_no && Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  if (a.roll_no && !b.roll_no) return -1;
  if (!a.roll_no && b.roll_no) return 1;
  return a.full_name.localeCompare(b.full_name);
}

const PHONE_RE = /^[0-9+ -]{7,20}$/;

/**
 * Tidies a person form for saving. Returns { error } or { row }.
 * @param {Record<string, any>} form
 * @param {"staff"|"student"} kind
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function cleanPerson(form, kind) {
  const t = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
  const full_name = t(form.full_name, 100);
  if (!full_name) return { error: "Please write a name." };
  const phone = t(form.phone, 20);
  const guardian_phone = t(form.guardian_phone, 20);
  if (phone && !PHONE_RE.test(phone)) return { error: "The phone number should have only digits, like 98XXXXXXXX." };
  if (guardian_phone && !PHONE_RE.test(guardian_phone)) return { error: "The guardian's phone should have only digits, like 98XXXXXXXX." };
  const joined_on = /^\d{4}-\d{2}-\d{2}$/.test(form.joined_on ?? "") ? form.joined_on : null;
  const row = { kind, full_name, phone, joined_on, notes: t(form.notes, 300), active: form.active !== false };
  // The login this staff member uses (teachers need one to enter marks). Students never have one.
  const user_id = kind === "staff" && typeof form.user_id === "string" && UUID_RE.test(form.user_id) ? form.user_id : null;
  if (kind === "student") {
    const class_name = t(form.class_name, 40);
    if (!class_name) return { error: "Please choose the class." };
    return {
      row: { ...row, class_name, section: t(form.section, 10), roll_no: t(form.roll_no, 10), guardian_name: t(form.guardian_name, 100), guardian_phone, position: "", photo_url: null, user_id: null },
    };
  }
  return {
    row: { ...row, position: t(form.position, 60), class_name: t(form.class_name, 40), section: "", roll_no: "", guardian_name: "", guardian_phone: "", photo_url: form.photo_url || null, user_id },
  };
}

export const STATUSES = [
  { id: "present", short: "P", label: "Present", on: "bg-green-600 text-white" },
  { id: "absent", short: "A", label: "Absent", on: "bg-red-600 text-white" },
  { id: "late", short: "L", label: "Late", on: "bg-amber-500 text-white" },
  { id: "leave", short: "Lv", label: "On leave", on: "bg-slate-500 text-white" },
];

/** Counts statuses among people; anyone without a mark counts as "notMarked". */
export function tally(people, marks) {
  const out = { present: 0, absent: 0, late: 0, leave: 0, notMarked: 0 };
  for (const p of people) {
    const s = marks[p.id];
    if (s && s in out) out[s] += 1;
    else out.notMarked += 1;
  }
  return out;
}

/** The calendar day where the person is, as YYYY-MM-DD. (toISOString() would give the UTC day,
 * which in Nepal is still yesterday before 5:45 in the morning.) */
export function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
