import { describe, expect, it } from "vitest";
import { addChoices, canReopen, checkOrderEdit, linesTotal, toLines, whyKept } from "./orders.js";

const order = {
  id: "o1", customer_name: "Asha", customer_phone: "9800000001", delivery_address: "Patan", note: "", payment_method: "cod", status: "new", paid_at: null,
  order_items: [{ id: "a", name: "Kurta (M)", unit_price: "1800.00", quantity: 2 }, { id: "b", name: "Scarf", unit_price: 500, quantity: 1 }],
};
const form = { name: "Asha", phone: "9800000001", address: "Patan", note: "" };

describe("correcting an order", () => {
  it("sends only the details when the items did not change", () => {
    const res = checkOrderEdit(order, { ...form, address: " Bhaktapur " }, toLines(order));
    expect(res).toMatchObject({ ok: true, args: { p_address: "Bhaktapur", p_items: null } });
  });
  it("sends the whole new list when they did", () => {
    const lines = [{ ...toLines(order)[0], quantity: "1" }, { key: "p:v", product_id: "p", variant_id: "v", price: 2000, quantity: "2" }];
    expect(linesTotal(lines)).toBe(5800);
    expect(checkOrderEdit(order, form, lines)).toMatchObject({ ok: true, args: { p_items: [{ id: "a", quantity: 1 }, { product_id: "p", variant_id: "v", quantity: 2 }] } });
  });
  it("refuses an empty order, a bad quantity and a bad phone number", () => {
    expect(checkOrderEdit(order, form, []).ok).toBe(false);
    expect(checkOrderEdit(order, form, [{ ...toLines(order)[0], quantity: "0" }]).ok).toBe(false);
    expect(checkOrderEdit(order, form, [{ ...toLines(order)[0], quantity: "1.5" }]).ok).toBe(false);
    expect(checkOrderEdit(order, { ...form, phone: "call me" }, toLines(order)).ok).toBe(false);
  });
  it("never sends items once a QR customer has sent a payment", () => {
    const res = checkOrderEdit({ ...order, payment_method: "qr", status: "payment_check" }, form, []);
    expect(res).toMatchObject({ ok: true, args: { p_items: null } });
  });
  it("offers one choice per size, and items without sizes once", () => {
    const list = addChoices([
      { id: "p", name: "Kurta", price: 2000, product_variants: [{ id: "v2", size: "L", colour: "", sort_order: 2 }, { id: "v1", size: "M", colour: "Red", sort_order: 1 }] },
      { id: "s", name: "Scarf", price: 500, product_variants: [] },
    ]);
    expect(list.map((c) => c.label)).toEqual(["Kurta (M, Red)", "Kurta (L)", "Scarf"]);
  });
});

it("keeps paid, unchecked and delivered orders from being deleted", () => {
  expect(whyKept(order)).toBe("");
  expect(whyKept({ ...order, status: "cancelled" })).toBe("");
  expect(whyKept({ ...order, status: "cancelled", paid_at: "2026-12-26" })).not.toBe("");
  expect(whyKept({ ...order, status: "payment_check" })).not.toBe("");
  expect(whyKept({ ...order, status: "delivered" })).not.toBe("");
});

it("opens cancelled orders again, but not an unpaid QR one", () => {
  expect(canReopen({ ...order, status: "cancelled" })).toBe(true);
  expect(canReopen({ ...order, status: "cancelled", payment_method: "qr" })).toBe(false);
  expect(canReopen(order)).toBe(false);
});

it("lets only people who check payments open a part-paid order again", () => {
  const part = { ...order, status: "cancelled", payment_method: "qr", paid_amount: 500 };
  expect(canReopen(part, true)).toBe(true);
  expect(canReopen(part, false)).toBe(false);
});
