import { fromBS, toBS } from "./bsDate.js";
import { sumAmounts } from "./fees.js";
import { MONEY_FORMS, booksCall, moneyLines } from "./books.js";
import { supabase } from "./supabase.js";

// From a photo of a day book to lines the owner checks, and from checked lines into the books.

export const KIND_NAMES = [{ id: "sale", name: "Sale", later: true }, ...MONEY_FORMS];
export const EXPENSES = [
  ["goods", "Goods and materials"], ["salaries", "Salaries"], ["rent", "Rent"], ["utilities", "Electricity, water, internet"],
  ["transport", "Transport and delivery"], ["advertising", "Advertising"], ["repairs", "Repairs"], ["other_expense", "Other expenses"],
];
const IN = new Set(["sale", "income", "customer", "in", "loan"]);
const OUT = new Set(["expense", "supplier", "out", "equipment", "loanPaid"]);

/** What the owner typed as a number: "1,400" is 1400. Not a clear amount gives 0. */
const typed = (/** @type {unknown} */ v) => (/^\d{1,7}(\.\d{1,2})?$/.test(String(v).replace(/[,\s]/g, "")) ? Number(String(v).replace(/[,\s]/g, "")) : 0);

/** Whether this kind asks how it was paid, and whether "later" is a possible answer. */
export function payment(/** @type {string} */ kind) {
  const form = KIND_NAMES.find((k) => k.id === kind);
  return { asks: kind === "sale" || Boolean(form && "debit" in form && (form.debit === "money" || form.credit === "money")), later: Boolean(form?.later) };
}

/** The day as 2026-12-29, or "" when there is no such day. Without a year it is the last time that day came by. */
export function resolveDay(/** @type {any} */ date, /** @type {string} */ today) {
  if (!date) return "";
  const make = (/** @type {number} */ y) => {
    if (date.calendar === "BS") return fromBS(y, date.month, date.day) ?? "";
    const iso = `${y}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
    const d = new Date(iso + "T00:00:00Z");
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : "";
  };
  if (date.year) return make(date.year);
  const now = date.calendar === "BS" ? toBS(today)?.year : Number(today.slice(0, 4));
  if (!now) return "";
  const iso = make(now);
  return iso && iso <= today ? iso : make(now - 1);
}

/** The lines to check. A line the AI was unsure about starts switched off. */
export function dayBookRows(/** @type {any} */ data, /** @type {string} */ today) {
  return (data?.lines ?? []).map((/** @type {any} */ l) => {
    const day = resolveDay(l.date, today);
    const pay = payment(l.kind);
    const why = [];
    if (l.unsure) why.push("Hard to read");
    if (!day) why.push("No clear date, so today is filled in");
    else if (day > today) why.push("This date is still to come");
    return {
      id: crypto.randomUUID(), // the same for a retry, so a line is never saved twice
      kind: l.kind, category: l.category, memo: l.text, amount: l.amount === null ? "" : String(l.amount),
      day: day || today, money: l.paid === "later" && !pay.later ? "cash" : l.paid, why, on: why.length === 0, status: "", error: "",
    };
  });
}

/** Marks lines that are perhaps in the books already: the same day and the same amount, each entry counted once. */
export function markTwins(/** @type {any[]} */ rows, /** @type {{ day: string, amount: number, entry_no: number, memo: string }[]} */ entries) {
  const left = [...entries];
  return rows.map((r) => {
    const at = left.findIndex((e) => e.day === r.day && e.amount === Number(r.amount));
    if (at < 0) return r;
    const [e] = left.splice(at, 1);
    return { ...r, on: false, why: [...r.why, `Perhaps already in the books: no. ${e.entry_no}, ${e.memo}`] };
  });
}

/** What is in the books on these days. Brings them up to date first, so website orders and bookings count too. */
export async function entriesOn(/** @type {string} */ businessId, /** @type {string[]} */ days) {
  for (let wrote = 3000; wrote >= 3000; ) {
    const s = await booksCall("books_sync", { p_business: businessId });
    if (s.error) return { entries: [], error: s.error };
    wrote = Number(s.data);
  }
  const { data, error } = await supabase.from("book_entries").select("id, entry_no, entry_date, memo, reverses, book_lines(debit)")
    .eq("business_id", businessId).in("entry_date", [...new Set(days)]).order("entry_no", { ascending: false }).limit(1000);
  if (error) return { entries: [], error: "Could not compare with your books." };
  const undone = new Set(data.map((e) => e.reverses).filter(Boolean));
  return {
    entries: data.filter((e) => !e.reverses && !undone.has(e.id)).map((e) => ({ day: e.entry_date, entry_no: e.entry_no, memo: e.memo, amount: sumAmounts(e.book_lines.map((l) => l.debit)) })),
    error: data.length === 1000 ? "There are too many entries on these days to compare them all." : "",
  };
}

/** Compares the lines with the totals written on the page. A difference often means a misread number or a missing line. */
export function totalsNote(/** @type {any[]} */ rows, /** @type {{ totalIn: number | null, totalOut: number | null }} */ page, /** @type {(n: number) => string} */ format) {
  const sum = (/** @type {Set<string>} */ set) => sumAmounts(rows.filter((r) => set.has(r.kind)).map((r) => typed(r.amount)));
  const parts = [];
  for (const [name, written, own] of /** @type {[string, number | null, number][]} */ ([["in", page.totalIn, sum(IN)], ["out", page.totalOut, sum(OUT)]])) {
    if (written !== null && written !== own) parts.push(`Money ${name}: the page says ${format(written)}, these lines make ${format(own)}.`);
  }
  return parts.join(" ");
}

/** What to fix before a line can be saved, or "". */
export function rowProblem(/** @type {any} */ r, /** @type {string} */ today) {
  if (!typed(r.amount)) return "Enter the amount.";
  if (String(r.memo).trim().length < 2) return "Write what it was for.";
  if (!/^\d{4}-\d\d-\d\d$/.test(r.day) || r.day > today) return "Choose a day that is not in the future.";
  return "";
}

/** Saves one checked line. Sales of the last 30 days also count in Analytics; older ones go only into the journal. */
export function saveRow(/** @type {string} */ businessId, /** @type {any} */ r, /** @type {{ oldestSale: string, sales: boolean }} */ opts) {
  const amount = typed(r.amount);
  const memo = String(r.memo).trim().slice(0, 200);
  const failed = "Not saved. Please try again.";
  if (r.kind === "sale" && opts.sales && r.day >= opts.oldestSale) {
    return booksCall("record_sale", {
      p_business: businessId, p_id: r.id, p_method: r.money === "later" ? "credit" : r.money, p_day: r.day, p_note: "From the day book",
      p_items: [{ kind: "other", name: memo.slice(0, 80), price: String(amount), quantity: "1" }],
    }, failed);
  }
  const form = r.kind === "sale" ? { debit: "money", credit: "sales" } : MONEY_FORMS.find((f) => f.id === r.kind);
  const money = r.money === "later" ? (r.kind === "sale" ? "receivable" : "payable") : r.money;
  return booksCall("add_book_entry", {
    p_business: businessId, p_id: r.id, p_day: r.day, p_memo: memo,
    p_lines: moneyLines(form, amount, money, r.kind === "income" ? "other_income" : r.category),
  }, failed);
}

/** "day book", "khata", "rokad"... in what someone writes with a photo. */
export const asksForDayBook = (/** @type {string} */ text) => /day\s?-?book|cash\s?book|khata|rokad|bahi|खाता|रोकड|बही|डे\s?बुक/i.test(text);
