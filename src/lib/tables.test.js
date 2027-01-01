import { expect, it, vi } from "vitest";
vi.mock("./supabase.js", () => ({ supabase: {} }));
import { billSum, debtors, openFor, sellable } from "./tables.js";

const row = (/** @type {object} */ more) => ({ sale_id: crypto.randomUUID(), sale_no: 1, sold_on: "2027-01-01", customer: "Hari", phone: "", note: "Table 3", total: 100, still_owed: 100, ...more });

it("adds a bill in paisa", () => {
  expect(billSum([{ unit_price: "0.10", quantity: 3 }, { unit_price: 120, quantity: 2 }])).toBe(240.3);
});
it("says how long a table is open", () => {
  const now = Date.parse("2027-01-01T12:00:00Z");
  expect(openFor("2027-01-01T11:35:00Z", now)).toBe("25 min");
  expect(openFor("2027-01-01T09:55:00Z", now)).toBe("2 h 5 min");
  expect(openFor("2027-01-01T12:00:30Z", now)).toBe("0 min"); // the phone's clock is behind
});
it("puts the debts of one person together, and keeps people with the same name apart by phone", () => {
  const list = debtors([row({ phone: "9800000001" }), row({ customer: " hari ", phone: "+977 9800000001", still_owed: 50 }), row({ phone: "9800000002", still_owed: 20 })]);
  expect(list.map((p) => [p.name, p.owed, p.sales.length])).toEqual([["Hari", 150, 2], ["Hari", 20, 1]]);
});
it("never joins sales without a name", () => {
  expect(debtors([row({ customer: "", note: "" }), row({ customer: "", note: "neighbour" })]).map((p) => p.name)).toEqual(["No name written", "neighbour"]);
});
it("lists one row per size", () => {
  expect(sellable([{ id: "p", name: "Tea", price: 30, product_variants: [{ id: "v", size: "Big", colour: "", stock: 4 }] }], [])).toMatchObject([{ key: "v", id: "p", name: "Tea (Big)", left: 4 }]);
});
