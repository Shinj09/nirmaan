import { describe, expect, it } from "vitest";
import {
  balanceInfo, billTotal, classIdFor, feeError, feeTotals, formatRs, itemsForClass, parseAmount, periodFor, rupeesInWords, statementRows,
} from "./fees.js";

describe("formatRs", () => {
  it("groups digits the Nepali way and shows paisa only when there are some", () => {
    expect(formatRs(3500)).toBe("Rs. 3,500");
    expect(formatRs(123456.5)).toBe("Rs. 1,23,456.50");
    expect(formatRs("10000000")).toBe("Rs. 1,00,00,000");
    expect(formatRs(-500)).toBe("-Rs. 500");
    expect(formatRs(null)).toBe("Rs. 0");
  });
});

describe("parseAmount", () => {
  it("reads what people type", () => {
    expect(parseAmount("3,500")).toBe(3500);
    expect(parseAmount("Rs. 1,23,456.50")).toBe(123456.5);
    expect(parseAmount(" रु 200 ")).toBe(200);
    expect(parseAmount("0")).toBe(0);
  });
  it("refuses what is not an amount", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("ask")).toBeNull();
    expect(parseAmount("10.555")).toBeNull();
    expect(parseAmount("10000001")).toBeNull();
    expect(parseAmount("-500")).toBeNull();
    expect(parseAmount("0", { allowZero: false })).toBeNull();
  });
  it("takes a minus only for discounts", () => {
    expect(parseAmount("-500", { allowNegative: true })).toBe(-500);
  });
});

describe("billTotal", () => {
  it("adds in paisa so decimals stay exact", () => {
    expect(billTotal([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
    expect(billTotal([{ amount: 3500 }, { amount: 500 }, { amount: -1000 }])).toBe(3000);
    expect(billTotal([])).toBe(0);
  });
});

describe("periodFor", () => {
  it("names the Bikram Sambat month", () => {
    expect(periodFor("2026-12-22")).toBe("Poush 2083");
    expect(periodFor("2026-04-14")).toBe("Baisakh 2083");
    expect(periodFor("not a date")).toBe("");
  });
});

describe("fee items for a class", () => {
  const classes = [{ id: "c4", name: "Grade 4", section: "A" }, { id: "c5", name: "Grade 5", section: "" }];
  const items = [
    { id: "1", class_id: null, active: true },
    { id: "2", class_id: "c4", active: true },
    { id: "3", class_id: "c5", active: true },
    { id: "4", class_id: null, active: false },
  ];
  it("finds the class by name and section", () => {
    expect(classIdFor(classes, "Grade 4", "A")).toBe("c4");
    expect(classIdFor(classes, "Grade 5", null)).toBe("c5");
    expect(classIdFor(classes, "Grade 6", "")).toBeNull();
  });
  it("gives school-wide items plus the class's own, active only", () => {
    expect(itemsForClass(items, "c4").map((i) => i.id)).toEqual(["1", "2"]);
    expect(itemsForClass(items, null).map((i) => i.id)).toEqual(["1"]);
  });
});

describe("balances", () => {
  it("reads a balance", () => {
    expect(balanceInfo(499.5)).toEqual({ tone: "due", text: "Due Rs. 499.50" });
    expect(balanceInfo(-200)).toEqual({ tone: "advance", text: "Advance Rs. 200" });
    expect(balanceInfo("0.00")).toEqual({ tone: "clear", text: "Paid up" });
  });
  it("adds up what students owe and what was paid ahead", () => {
    expect(feeTotals([{ balance: 1000 }, { balance: "499.50" }, { balance: -200 }, { balance: 0 }])).toEqual({ due: 1499.5, advance: 200, owing: 2 });
  });
});

describe("statementRows", () => {
  it("puts the newest first, and a payment before the bill of the same day", () => {
    const rows = statementRows(
      [{ issued_on: "2026-12-01", bill_no: 1 }, { issued_on: "2026-12-20", bill_no: 7 }],
      [{ paid_on: "2026-12-20", receipt_no: 3 }, { paid_on: "2026-12-10", receipt_no: 2 }],
    );
    expect(rows.map((r) => r.kind + r.no)).toEqual(["payment3", "bill7", "payment2", "bill1"]);
  });
});

describe("rupeesInWords", () => {
  it("writes amounts the way receipts in Nepal do", () => {
    expect(rupeesInWords(3500)).toBe("Three thousand five hundred rupees only");
    expect(rupeesInWords(123456.5)).toBe("One lakh twenty-three thousand four hundred fifty-six rupees and fifty paisa only");
    expect(rupeesInWords(10000000)).toBe("One crore rupees only");
    expect(rupeesInWords(1)).toBe("One rupee only");
    expect(rupeesInWords(0)).toBe("Zero rupees only");
    expect(rupeesInWords(2015)).toBe("Two thousand fifteen rupees only");
  });
});

describe("feeError", () => {
  it("shows the database's own words, and plain words otherwise", () => {
    expect(feeError({ code: "22023", message: "Choose how it was paid." })).toBe("Choose how it was paid.");
    expect(feeError({ code: "42501", message: "Only the owner or an admin can make fee bills." })).toBe("Only the owner or an admin can make fee bills.");
    expect(feeError({ code: "42501", message: 'new row violates row-level security policy for table "fee_items"' })).toBe("Only the owner or an admin can do this.");
    expect(feeError({ code: "PGRST202", message: "Could not find the function" })).toBe("Fees are not set up on this server yet.");
    expect(feeError({ code: "XX000", message: "boom" }, "Not saved.")).toBe("Not saved.");
    expect(feeError(null)).toBe("");
  });
});
