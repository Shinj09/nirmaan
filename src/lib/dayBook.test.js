import { describe, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn(async () => ({ data: 1, error: null })));
vi.mock("./supabase.js", () => ({ supabase: { rpc } }));
import { CATEGORIES, KINDS, bookAmount, cleanDayBook } from "../../supabase/functions/_shared/day-book.ts";
import { EXPENSES, KIND_NAMES, asksForDayBook, dayBookRows, markTwins, payment, resolveDay, rowProblem, saveRow, totalsNote } from "./dayBook.js";
import { cleanAction } from "./assistantActions.js";

const today = "2026-12-29";

describe("what the AI read", () => {
  it("takes one clear amount and never guesses", () => {
    expect(["१,२५०/-", "Rs. 1,20,000", "240.50", 75].map(bookAmount)).toEqual([1250, 120000, 240.5, 75]);
    expect(["12?0", "2 x 120", "0", "-50", "", null, "99999999"].map(bookAmount)).toEqual([null, null, null, null, null, null, null]);
  });
  it("keeps an unreadable line visible, marked as unsure, and drops phone numbers", () => {
    const page = cleanDayBook({ lines: [{ text: "Ram 9841234567 rice", amount: "4?0", kind: "sale", paid: "cash" }, { text: "Rent", amount: "५०००", kind: "steal", paid: "gold", date: { calendar: "AD", year: "83", month: 9, day: 14 } }] });
    expect(page.lines[0]).toMatchObject({ text: "Ram rice", amount: null, unsure: true });
    expect(page.lines[1]).toMatchObject({ amount: 5000, kind: "expense", paid: "cash", unsure: true, date: { calendar: "BS", year: 2083 } });
  });
  it("survives nonsense", () => {
    for (const bad of [null, {}, { lines: "x" }, { lines: [null, 3] }]) expect(cleanDayBook(bad).isDayBook).toBe(false);
    expect(cleanDayBook({ lines: Array(60).fill({ text: "a", amount: 1, kind: "sale" }) })).toMatchObject({ more: true });
  });
  it("uses the same names on the server and in the app", () => {
    expect(KIND_NAMES.map((k) => k.id).sort()).toEqual([...KINDS].sort());
    expect(EXPENSES.map(([k]) => k)).toEqual(CATEGORIES);
  });
});

describe("the lines to check", () => {
  it("reads Nepali and English dates, and a missing year as the last time", () => {
    expect(resolveDay({ calendar: "BS", year: 2083, month: 9, day: 14 }, today)).toBe(today);
    expect(resolveDay({ calendar: "BS", year: null, month: 9, day: 14 }, today)).toBe(today);
    expect(resolveDay({ calendar: "AD", year: null, month: 12, day: 31 }, today)).toBe("2025-12-31");
    expect(resolveDay({ calendar: "AD", year: 2026, month: 2, day: 31 }, today)).toBe("");
  });
  it("switches off what needs a look", () => {
    const line = { text: "Tea", amount: 50, kind: "expense", category: "other_expense", paid: "cash", unsure: false, date: { calendar: "AD", year: 2026, month: 12, day: 29 } };
    const rows = dayBookRows({ lines: [line, { ...line, unsure: true }, { ...line, date: null }, { ...line, date: { ...line.date, year: 2027 } }] }, today);
    expect(rows.map((r) => r.on)).toEqual([true, false, false, false]);
    expect(rowProblem(rows[3], today)).toMatch(/future/);
    expect(rowProblem({ ...rows[0], amount: "" }, today)).toMatch(/amount/);
  });
  it("notices lines that are in the books already, each entry once", () => {
    const r = { day: today, amount: "700", why: [], on: true };
    const marked = markTwins([r, r, { ...r, amount: "701" }], [{ day: today, amount: 700, entry_no: 4, memo: "Order #12" }]);
    expect(marked.map((x) => x.on)).toEqual([false, true, true]);
    expect(marked[0].why[0]).toContain("no. 4, Order #12");
  });
  it("compares with the totals on the page", () => {
    const rows = [{ kind: "sale", amount: "1,100" }, { kind: "expense", amount: "40" }, { kind: "toBank", amount: "999" }];
    const f = (/** @type {number} */ n) => String(n);
    expect(totalsNote(rows, { totalIn: 1100, totalOut: 40 }, f)).toBe("");
    expect(totalsNote(rows, { totalIn: null, totalOut: null }, f)).toBe("");
    expect(totalsNote(rows, { totalIn: 190, totalOut: 40 }, f)).toBe("Money in: the page says 190, these lines make 1100.");
  });
});

describe("saving", () => {
  const opts = { oldestSale: "2026-11-29", sales: true };
  const row = { id: "x", kind: "sale", category: "rent", memo: "Rice", amount: "1,240", day: today, money: "later" };
  const sent = async (/** @type {object} */ part, o = opts) => { rpc.mockClear(); await saveRow("b", { ...row, ...part }, o); return /** @type {any} */ (rpc.mock.calls[0]); };
  it("writes a new sale as a sale, and an old one or a switched-off one in the journal", async () => {
    expect(await sent({})).toMatchObject(["record_sale", { p_method: "credit", p_items: [{ price: "1240", quantity: "1" }] }]);
    for (const call of [await sent({ day: "2026-10-01" }), await sent({}, { ...opts, sales: false })]) {
      expect(call).toMatchObject(["add_book_entry", { p_id: "x", p_lines: [{ key: "receivable", debit: "1240" }, { key: "sales", credit: "1240" }] }]);
    }
  });
  it("puts every kind on two different accounts", async () => {
    for (const k of KINDS.filter((k) => k !== "sale")) {
      const [name, args] = await sent({ kind: k, money: payment(k).later ? "later" : "bank" });
      expect(name).toBe("add_book_entry");
      expect(args.p_lines[0].key).toBeTruthy();
      expect(args.p_lines[1].key).toBeTruthy();
      expect(args.p_lines[0].key).not.toBe(args.p_lines[1].key);
    }
  });
});

it("knows a day book by its names, and offers it only to the owner and admins with a photo", () => {
  expect(["my day book", "yo khata ho", "रोकड बही"].every(asksForDayBook)).toBe(true);
  expect(asksForDayBook("Add this as a product")).toBe(false);
  const ctx = { products: [], hasPhoto: true };
  expect(cleanAction({ type: "read_daybook" }, { ...ctx, role: "admin" })).toEqual({ type: "read_daybook" });
  expect(cleanAction({ type: "read_daybook" }, { ...ctx, role: "staff" })).toBeNull();
  expect(cleanAction({ type: "read_daybook" }, { ...ctx, role: "owner", hasPhoto: false })).toBeNull();
});
