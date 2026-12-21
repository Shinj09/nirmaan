// Bikram Sambat (BS) dates for display. The database keeps ordinary (AD) dates; this only converts
// them for showing. The BS calendar has no formula: the bikram-sambat package carries the official
// month-length table, which ends at BS 2090 (April 2034). Outside it these helpers return null or the
// AD date alone, never a guessed BS date.
import { toBik, toDev, toGreg, daysInMonth } from "bikram-sambat";

export const BS_MONTHS = ["Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Asoj", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"];
/** Month names in Nepali, spelled as the bikram-sambat package spells them. */
export const BS_MONTHS_NE = BS_MONTHS.map((_, i) => toDev(2081, i + 1, 1).month);

const pad = (n) => String(n).padStart(2, "0");
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {string} iso an AD date like "2024-04-13"
 * @returns {{ year: number, month: number, day: number } | null} month is 1-12
 */
export function toBS(iso) {
  if (typeof iso !== "string" || !ISO_RE.test(iso)) return null;
  try {
    const r = toBik(iso);
    return { year: r.year, month: r.month, day: r.day };
  } catch {
    return null;
  }
}

/**
 * @param {number} year BS year
 * @param {number} month 1-12
 * @param {number} day
 * @returns {string | null} the AD date as "YYYY-MM-DD"
 */
export function fromBS(year, month, day) {
  try {
    const g = toGreg(year, month, day);
    return `${g.year}-${pad(g.month)}-${pad(g.day)}`;
  } catch {
    return null;
  }
}

/** Nepali (Devanagari) digits. @param {number | string} n */
export const nepaliDigits = (n) => String(n).replace(/[0-9]/g, (c) => String.fromCharCode(0x0966 + Number(c)));

/**
 * "7 Poush 2083", or "७ पुस २०८३" with nepali: true. Empty string when out of range.
 * @param {string} iso
 * @param {{ nepali?: boolean, withYear?: boolean }} [opts]
 */
export function formatBS(iso, { nepali = false, withYear = true } = {}) {
  const d = toBS(iso);
  if (!d) return "";
  const month = (nepali ? BS_MONTHS_NE : BS_MONTHS)[d.month - 1];
  const parts = nepali ? [nepaliDigits(d.day), month, withYear ? nepaliDigits(d.year) : ""] : [d.day, month, withYear ? d.year : ""];
  return parts.filter((p) => p !== "").join(" ");
}

/**
 * Both calendars, for labels: "7 Poush 2083 (22 Dec 2026)". Falls back to the AD date alone.
 * @param {string} iso
 */
export function formatBoth(iso) {
  if (typeof iso !== "string" || !ISO_RE.test(iso)) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const ad = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const bs = formatBS(iso);
  return bs ? `${bs} (${ad})` : ad;
}

/**
 * The days of one BS month, for a month grid.
 * @param {number} year BS year
 * @param {number} month 1-12
 * @returns {{ day: number, iso: string, weekday: number }[] | null} weekday 0 = Sunday
 */
export function bsMonthDays(year, month) {
  let count;
  try {
    count = daysInMonth(year, month);
  } catch {
    return null;
  }
  if (!count) return null;
  const out = [];
  for (let day = 1; day <= count; day++) {
    const iso = fromBS(year, month, day);
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    out.push({ day, iso, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() });
  }
  return out;
}

/** The BS month after or before this one. @param {number} year @param {number} month @param {number} step */
export function shiftBSMonth(year, month, step) {
  const index = year * 12 + (month - 1) + step;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
