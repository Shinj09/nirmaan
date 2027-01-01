import { BS_MONTHS, formatBS, fromBS, toBS } from "./bsDate.js";
import { sumAmounts } from "./fees.js";
import { supabase } from "./supabase.js";

// Analytics and bookkeeping (migration 0039). The database adds up and decides who may see it; this only prepares it for the screen.

/** Today in Nepal, whatever the clock of this device is set to. */
export const nepalToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" });

export function addDays(/** @type {string} */ iso, /** @type {number} */ n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The periods to choose from. The Nepali fiscal year starts on 1 Shrawan. @returns {{ id: string, name: string, from: string, to: string }[]} */
export function periods(/** @type {string} */ today) {
  const list = [
    { id: "today", name: "Today", from: today, to: today },
    { id: "week", name: "Last 7 days", from: addDays(today, -6), to: today },
    { id: "days30", name: "Last 30 days", from: addDays(today, -29), to: today },
  ];
  const bs = toBS(today);
  const add = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string | null} */ from, /** @type {string | null} */ next) => {
    if (from && next) list.push({ id, name, from, to: next > today ? today : addDays(next, -1) });
  };
  if (!bs) return list;
  const { year, month } = bs;
  const before = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  add("month", `This month (${BS_MONTHS[month - 1]})`, fromBS(year, month, 1), month === 12 ? fromBS(year + 1, 1, 1) : fromBS(year, month + 1, 1));
  add("lastMonth", `Last month (${BS_MONTHS[before.m - 1]})`, fromBS(before.y, before.m, 1), fromBS(year, month, 1));
  const start = month >= 4 ? year : year - 1;
  const label = (/** @type {number} */ y) => `${y}/${String(y + 1).slice(-2)}`;
  add("year", `Fiscal year ${label(start)}`, fromBS(start, 4, 1), fromBS(start + 1, 4, 1));
  add("lastYear", `Fiscal year ${label(start - 1)}`, fromBS(start - 1, 4, 1), fromBS(start, 4, 1));
  return list;
}

/**
 * The bars of the income chart: one per day, for long periods one per week or Nepali month. Empty days stay visible as 0.
 * @param {{ day: string, amount: number, count: number }[]} days
 */
export function buckets(days, /** @type {string} */ from, /** @type {string} */ to) {
  const known = new Map(days.map((d) => [d.day, d]));
  /** @type {{ key: string, label: string, amount: number, count: number }[]} */
  const out = [];
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const step = length <= 31 ? "day" : length <= 120 ? "week" : "month";
  for (let i = 0, day = from; i < length; i++, day = addDays(day, 1)) {
    const bs = toBS(day);
    const key = step === "day" ? day : step === "week" ? "w" + Math.floor(i / 7) : bs ? `${bs.year}-${bs.month}` : day.slice(0, 7);
    let last = out[out.length - 1];
    if (last?.key !== key) {
      const label = step === "month" ? (bs ? `${BS_MONTHS[bs.month - 1]} ${bs.year}` : key) : (step === "week" ? "Week from " : "") + (formatBS(day, { withYear: false }) || day);
      last = { key, label, amount: 0, count: 0 };
      out.push(last);
    }
    const d = known.get(day);
    if (d) {
      last.amount = sumAmounts([last.amount, d.amount]);
      last.count += Number(d.count);
    }
  }
  return out;
}

/** "12% more than the 7 days before". Nothing to compare with gives no percentage. */
export function comparison(/** @type {number} */ now, /** @type {number} */ before, /** @type {number} */ days) {
  const span = days === 1 ? "the day before" : `the ${days} days before`;
  if (!before) return now ? `Nothing came in during ${span}` : "";
  const change = Math.round(((now - before) / before) * 100);
  return change === 0 ? `Same as ${span}` : `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than ${span}`;
}

/**
 * Trial balance, profit and loss, and balance sheet, all from the same accounts.
 * @param {{ code: number, name: string, kind: string, opening: number, debit: number, credit: number }[]} accounts
 */
export function statements(accounts) {
  const rows = accounts.map((a) => ({ ...a, closing: sumAmounts([a.opening, a.debit, -a.credit]) }));
  const used = rows.filter((a) => a.closing || Number(a.debit) || Number(a.credit));
  const moved = (/** @type {string} */ kind, /** @type {1 | -1} */ sign) => used.filter((a) => a.kind === kind)
    .map((a) => ({ name: a.name, amount: sumAmounts([sign * a.debit, -sign * a.credit]) })).filter((a) => a.amount);
  const left = (/** @type {string} */ kind, /** @type {1 | -1} */ sign) => used.filter((a) => a.kind === kind && a.closing).map((a) => ({ name: a.name, amount: sign * a.closing }));
  const total = (/** @type {{ amount: number }[]} */ list) => sumAmounts(list.map((a) => a.amount));
  const income = moved("income", -1);
  const expenses = moved("expense", 1);
  const assets = left("asset", 1);
  const liabilities = left("liability", -1);
  const kept = -sumAmounts(rows.filter((a) => a.kind === "income" || a.kind === "expense").map((a) => a.closing)) || 0;
  const equity = [...left("equity", -1), ...(kept ? [{ name: "Profit or loss since the start", amount: kept }] : [])];
  return {
    trial: used.filter((a) => a.closing).map((a) => ({ code: a.code, name: a.name, debit: Math.max(a.closing, 0), credit: Math.max(-a.closing, 0) })),
    income, expenses, totalIncome: total(income), totalExpenses: total(expenses), profit: sumAmounts([total(income), -total(expenses)]),
    assets, liabilities, equity, totalAssets: total(assets), totalOwed: sumAmounts([total(liabilities), total(equity)]),
  };
}

/** A file for Excel. A text that starts like a formula gets a ' in front, so Excel shows it and does not run it. */
export function toCsv(/** @type {(string | number)[][]} */ rows) {
  const cell = (/** @type {string | number} */ v) => {
    const text = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(/** @type {string} */ name, /** @type {(string | number)[][]} */ rows) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** What an owner does, and the two accounts behind it. "pick" is the kind of account they choose, "money" where cash or bank goes. */
export const MONEY_FORMS = [
  { id: "expense", name: "Paid an expense", debit: "pick", credit: "money", pick: "expense", later: true },
  { id: "income", name: "Got other income", debit: "money", credit: "pick", pick: "income" },
  { id: "customer", name: "A customer paid what they owed", debit: "money", credit: "receivable" },
  { id: "supplier", name: "Paid a supplier you owed", debit: "payable", credit: "money" },
  { id: "in", name: "You put money in (also the money you started with)", debit: "money", credit: "capital" },
  { id: "out", name: "You took money out for yourself", debit: "drawings", credit: "money" },
  { id: "equipment", name: "Bought equipment or furniture", debit: "equipment", credit: "money", later: true },
  { id: "toBank", name: "Put cash into the bank", debit: "bank", credit: "cash" },
  { id: "toCash", name: "Took cash out of the bank", debit: "cash", credit: "bank" },
  { id: "loan", name: "Got a loan", debit: "money", credit: "loan" },
  { id: "loanPaid", name: "Paid back a loan", debit: "loan", credit: "money" },
];

/** The two lines of one of the forms above. "picked" is the id of an account, or the key of one that every business has. */
export function moneyLines(/** @type {any} */ form, /** @type {number} */ amount, /** @type {string} */ money, /** @type {string} */ picked) {
  const side = (/** @type {string} */ s) => (s === "money" ? { key: money } : s === "pick" ? (/^[0-9a-f-]{36}$/.test(picked) ? { account: picked } : { key: picked }) : { key: s });
  return [{ ...side(form.debit), debit: String(amount), credit: "0" }, { ...side(form.credit), debit: "0", credit: String(amount) }];
}

const sentence = (/** @type {any} */ error, /** @type {string} */ fallback) => {
  if (error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42P01") return "Sales and books are not on the server yet.";
  return ["22023", "42501"].includes(error.code) && /^[A-Z][^<>]{3,160}\.$/.test(error.message ?? "") ? error.message : fallback;
};

/** Calls one of the functions of migration 0039. @returns {Promise<{ data: any, error: string }>} */
export async function booksCall(/** @type {string} */ name, /** @type {Record<string, unknown>} */ args, fallback = "Could not load the numbers. Please try again.") {
  const { data, error } = await supabase.rpc(name, args);
  return { data, error: error ? sentence(error, fallback) : "" };
}

export const PAGE = 30;
export async function journal(/** @type {string} */ businessId, /** @type {string} */ from, /** @type {string} */ to, offset = 0, size = PAGE) {
  const { data, error } = await supabase.from("book_entries")
    .select("id, entry_no, entry_date, memo, source, reverses, created_by_name, book_lines(position, debit, credit, book_accounts(code, name))")
    .eq("business_id", businessId).gte("entry_date", from).lte("entry_date", to)
    .order("entry_no", { ascending: false }).order("position", { referencedTable: "book_lines" }).range(offset, offset + size - 1);
  return { rows: /** @type {any[]} */ (data ?? []), error: error ? sentence(error, "Could not load the journal. Please try again.") : "" };
}

export async function recentSales(/** @type {string} */ businessId) {
  const { data, error } = await supabase.from("sales")
    .select("id, sale_no, sold_on, method, total, paid_now, paid_method, note, customer_name, sold_by_name, voided_at, void_reason, sale_items(name, quantity)")
    .eq("business_id", businessId).order("sale_no", { ascending: false }).limit(PAGE);
  return { rows: /** @type {any[]} */ (data ?? []), error: error ? sentence(error, "Could not load the sales. Please try again.") : "" };
}
