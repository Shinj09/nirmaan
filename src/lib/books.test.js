import { describe, expect, it, vi } from "vitest";
vi.mock("./supabase.js", () => ({ supabase: null }));
import { MONEY_FORMS, addDays, buckets, comparison, moneyLines, nepalToday, periods, statements, toCsv } from "./books.js";

describe("periods", () => {
  it("uses Nepal's day, also just after midnight there", () => {
    expect(nepalToday(new Date("2026-12-29T18:30:00Z"))).toBe("2026-12-30");
  });
  it("knows the Nepali month and the fiscal year from 1 Shrawan", () => {
    const list = periods("2026-12-29");
    const year = list.find((p) => p.id === "year");
    expect(year?.name).toBe("Fiscal year 2083/84");
    expect(year?.from).toMatch(/^2026-07-1[67]$/);
    expect(year?.to).toBe("2026-12-29");
    const last = list.find((p) => p.id === "lastMonth");
    const now = list.find((p) => p.id === "month");
    expect(addDays(String(last?.to), 1)).toBe(now?.from);
    expect(now?.name).toContain("Poush");
  });
});

it("draws empty days as 0 and joins long periods without losing money", () => {
  const days = [{ day: "2026-12-02", amount: 100.1, count: 1 }, { day: "2026-12-03", amount: 0.2, count: 2 }];
  expect(buckets(days, "2026-12-01", "2026-12-03").map((b) => b.amount)).toEqual([0, 100.1, 0.2]);
  for (const from of ["2026-10-01", "2026-02-01"]) {
    const long = buckets(days, from, "2026-12-29");
    expect(long.length).toBeLessThan(20);
    expect(long.reduce((n, b) => n + b.amount, 0)).toBeCloseTo(100.3);
  }
});

it("compares only when there is something to compare with", () => {
  expect(comparison(150, 100, 7)).toBe("50% more than the 7 days before");
  expect(comparison(50, 100, 1)).toBe("50% less than the day before");
  expect(comparison(50, 0, 7)).not.toContain("%");
});

it("makes statements that agree with each other", () => {
  const a = (/** @type {number} */ code, /** @type {string} */ kind, opening = 0, debit = 0, credit = 0) => ({ code, name: "A" + code, kind, opening, debit, credit });
  const s = statements([a(1000, "asset", 500, 1000.5, 300), a(2000, "liability", 0, 0, 200), a(3000, "equity", -400), a(4000, "income", -100, 0, 1000.5), a(5000, "expense", 0, 500), a(5100, "expense")]);
  expect([s.totalIncome, s.totalExpenses, s.profit]).toEqual([1000.5, 500, 500.5]);
  expect([s.totalAssets, s.totalOwed]).toEqual([1200.5, 1200.5]);
  expect(s.trial.reduce((n, t) => n + t.debit - t.credit, 0)).toBeCloseTo(0);
  expect(s.trial.some((t) => t.code === 5100)).toBe(false);
});

it("gives every form two equal sides", () => {
  for (const f of MONEY_FORMS) {
    const [d, c] = moneyLines(f, 10, "cash", "some-id");
    expect([d.debit, d.credit, c.debit, c.credit]).toEqual(["10", "0", "0", "10"]);
    expect(d.key ?? d.account).not.toBe(c.key ?? c.account);
  }
});

it("writes a safe Excel file", () => {
  expect(toCsv([["=HYPERLINK(1)", 'a "b", c', -5]])).toBe("\uFEFF'=HYPERLINK(1),\"a \"\"b\"\", c\",-5");
});
