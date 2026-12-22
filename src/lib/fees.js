import { BS_MONTHS, toBS } from "./bsDate.js";

// Fees: plain helpers for the Fees page, receipts and the family page. No database calls here.
// The database (migration 0019) checks everything again; these only make the screens friendly.

export const METHODS = [
  { id: "cash", name: "Cash" },
  { id: "bank", name: "Bank transfer" },
  { id: "esewa", name: "eSewa" },
  { id: "khalti", name: "Khalti" },
  { id: "fonepay", name: "Fonepay QR" },
  { id: "cheque", name: "Cheque" },
  { id: "other", name: "Other" },
];

export const FREQUENCIES = [
  { id: "monthly", name: "Every month" },
  { id: "term", name: "Every term" },
  { id: "yearly", name: "Every year" },
  { id: "once", name: "Once" },
];

/** The largest single amount the database accepts: Rs. 1,00,00,000. */
export const MAX_AMOUNT = 10000000;

export const methodName = (id) => METHODS.find((m) => m.id === id)?.name ?? "Other";
export const frequencyName = (id) => FREQUENCIES.find((f) => f.id === id)?.name ?? "";

/**
 * Rupees with Nepali digit groups: 123456.5 → "Rs. 1,23,456.50"; 3500 → "Rs. 3,500".
 * @param {number | string | null | undefined} n
 */
export function formatRs(n) {
  const v = Number(n) || 0;
  const paisa = Math.round(Math.abs(v) * 100) % 100 !== 0;
  const text = Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: paisa ? 2 : 0, maximumFractionDigits: 2 });
  return (v < 0 ? "-" : "") + "Rs. " + text;
}

/**
 * Reads what someone typed: "3,500", "Rs 3500" and "3500.5" all work.
 * Null when it is not an amount, has more than 2 decimals or is above Rs. 1,00,00,000.
 * @param {string | number} text
 * @param {{ allowNegative?: boolean, allowZero?: boolean }} [opts]
 * @returns {number | null}
 */
export function parseAmount(text, { allowNegative = false, allowZero = true } = {}) {
  const clean = String(text ?? "").replace(/rs\.?|npr|रु\.?|,|\s/gi, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null;
  const n = Number(clean);
  if ((!allowNegative && n < 0) || (!allowZero && n === 0) || Math.abs(n) > MAX_AMOUNT) return null;
  return n === 0 ? 0 : n;
}

/** Adds money in paisa, so 0.1 + 0.2 is 0.3 and not 0.30000000000000004. */
export function sumAmounts(amounts) {
  return amounts.reduce((sum, a) => sum + Math.round((Number(a) || 0) * 100), 0) / 100;
}

/** @param {{ amount: number | string }[]} lines */
export const billTotal = (lines) => sumAmounts(lines.map((l) => l.amount));

/** The Bikram Sambat month of a day, as a bill period: "2026-12-22" → "Poush 2083". */
export function periodFor(iso) {
  const bs = toBS(iso);
  return bs ? `${BS_MONTHS[bs.month - 1]} ${bs.year}` : "";
}

/** The class row for a student's class name and section, or null. */
export function classIdFor(classes, className, section) {
  return classes.find((c) => c.name === className && (c.section || "") === (section || ""))?.id ?? null;
}

/** Active fee items for a class: the school-wide ones plus the class's own. Null class: school-wide only. */
export function itemsForClass(items, classId) {
  return items.filter((i) => i.active && (!i.class_id || i.class_id === classId));
}

/**
 * How a balance reads: due (owes money), advance (paid more than billed) or clear.
 * @returns {{ tone: "due" | "advance" | "clear", text: string }}
 */
export function balanceInfo(balance) {
  const b = Math.round((Number(balance) || 0) * 100) / 100;
  if (b > 0) return { tone: "due", text: "Due " + formatRs(b) };
  if (b < 0) return { tone: "advance", text: "Advance " + formatRs(-b) };
  return { tone: "clear", text: "Paid up" };
}

/** Totals over the students list: money due, advances, and how many students owe. */
export function feeTotals(rows) {
  let due = 0;
  let advance = 0;
  let owing = 0;
  for (const r of rows) {
    const b = Math.round((Number(r.balance) || 0) * 100);
    if (b > 0) {
      due += b;
      owing += 1;
    } else if (b < 0) advance -= b;
  }
  return { due: due / 100, advance: advance / 100, owing };
}

/**
 * Bills and payments in one list, newest first. On the same day a payment comes before the bill it pays.
 * @template B, P
 * @param {(B & { issued_on: string, bill_no: number })[]} bills
 * @param {(P & { paid_on: string, receipt_no: number })[]} payments
 */
export function statementRows(bills, payments) {
  const rows = [
    ...bills.map((b) => ({ kind: /** @type {const} */ ("bill"), date: b.issued_on, no: b.bill_no, bill: b, payment: null })),
    ...payments.map((p) => ({ kind: /** @type {const} */ ("payment"), date: p.paid_on, no: p.receipt_no, bill: null, payment: p })),
  ];
  return rows.sort((a, b) => b.date.localeCompare(a.date) || (a.kind === b.kind ? b.no - a.no : a.kind === "payment" ? -1 : 1));
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const below100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : ""));
const below1000 = (n) => [n >= 100 ? ONES[Math.floor(n / 100)] + " hundred" : "", n % 100 ? below100(n % 100) : ""].filter(Boolean).join(" ");

/** Whole numbers in the lakh and crore system: 123456 → "one lakh twenty-three thousand four hundred fifty-six". */
function wholeWords(n) {
  if (n === 0) return "zero";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  return [
    crore ? wholeWords(crore) + " crore" : "",
    lakh ? below100(lakh) + " lakh" : "",
    thousand ? below100(thousand) + " thousand" : "",
    n % 1000 ? below1000(n % 1000) : "",
  ].filter(Boolean).join(" ");
}

/** For receipts: 3500 → "Three thousand five hundred rupees only". */
export function rupeesInWords(amount) {
  const total = Math.round(Math.abs(Number(amount) || 0) * 100);
  const rupees = Math.floor(total / 100);
  const paisa = total % 100;
  const text = wholeWords(rupees) + (rupees === 1 ? " rupee" : " rupees") + (paisa ? " and " + below100(paisa) + " paisa" : "") + " only";
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * A message for a failed fees call. The database's own messages (42501, 22023) are written for people, so they are shown as they are.
 * @param {{ code?: string, message?: string } | null} error
 */
export function feeError(error, fallback = "That did not work. Please try again.") {
  if (!error) return "";
  if (error.code === "PGRST202" || error.code === "PGRST205") return "Fees are not set up on this server yet.";
  if (error.code === "42501") return /row-level security|permission denied/i.test(error.message ?? "") ? "Only the owner or an admin can do this." : error.message;
  if (error.code === "22023") return error.message;
  if (error.code === "23505") return "That was already saved. Reload the page to see it.";
  return fallback;
}
