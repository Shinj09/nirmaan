import { describe, it, expect } from "vitest";
import { bsMonthDays, formatBS, formatBoth, fromBS, shiftBSMonth, toBS } from "./bsDate.js";

describe("Bikram Sambat dates", () => {
  it("knows the Nepali New Years", () => {
    // 1 Baisakh 2080, 2081 and 2082.
    expect(toBS("2023-04-14")).toEqual({ year: 2080, month: 1, day: 1 });
    expect(toBS("2024-04-13")).toEqual({ year: 2081, month: 1, day: 1 });
    expect(toBS("2025-04-14")).toEqual({ year: 2082, month: 1, day: 1 });
    expect(fromBS(2081, 1, 1)).toBe("2024-04-13");
  });

  it("goes there and back for every day of a year", () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 864e5) {
      const iso = new Date(t).toISOString().slice(0, 10);
      const b = toBS(iso);
      expect(fromBS(b.year, b.month, b.day)).toBe(iso);
    }
  });

  it("formats in English and Nepali", () => {
    expect(formatBS("2024-04-13")).toBe("1 Baisakh 2081");
    expect(formatBS("2024-04-13", { nepali: true })).toBe("१ बैशाख २०८१");
    expect(formatBS("2024-04-13", { withYear: false })).toBe("1 Baisakh");
    expect(formatBoth("2024-04-13")).toBe("1 Baisakh 2081 (13 Apr 2024)");
  });

  it("never guesses outside the official table", () => {
    expect(toBS("2040-01-01")).toBeNull();
    expect(formatBS("2040-01-01")).toBe("");
    expect(formatBoth("2040-01-01")).toBe("1 Jan 2040");
    expect(toBS("not a date")).toBeNull();
    expect(bsMonthDays(2095, 1)).toBeNull();
  });

  it("builds month grids and steps across years", () => {
    const days = bsMonthDays(2081, 1);
    expect(days[0]).toEqual({ day: 1, iso: "2024-04-13", weekday: 6 }); // a Saturday
    expect(days).toHaveLength(31);
    expect(shiftBSMonth(2081, 12, 1)).toEqual({ year: 2082, month: 1 });
    expect(shiftBSMonth(2082, 1, -1)).toEqual({ year: 2081, month: 12 });
  });
});
