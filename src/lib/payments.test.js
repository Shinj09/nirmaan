import { describe, expect, it } from "vitest";
import { amountDue, askText, checkMethod, checkPaymentSettings, claimText, cleanAmount, cleanRef, EMPTY_METHOD, moneyOf, needsYou, newsText, waLink, isSale, orderPath, paymentOptions, qrWarning } from "./payments.js";

describe("payment helpers", () => {
  it("tidies a transaction number the way the database does", () => {
    expect(cleanRef(" ab12 cd34 ")).toBe("AB12CD34");
    expect(cleanRef("abc")).toBe("");
    expect(cleanRef("<script>")).toBe("");
    expect(cleanRef(null)).toBe("");
  });

  it("falls back to cash on delivery when the options cannot be read", () => {
    expect(paymentOptions(null)).toEqual({ cod: true, qr: false, methods: [] });
    expect(paymentOptions({ cod: false, qr: false })).toEqual({ cod: true, qr: false, methods: [] });
    expect(paymentOptions({ cod: false, qr: true })).toEqual({ cod: false, qr: true, methods: [] });
    expect(paymentOptions({ cod: false, qr: true, methods: [{ id: "a", name: "eSewa" }, { id: 1 }, null] }).methods).toEqual([{ id: "a", name: "eSewa" }]);
    expect(paymentOptions({ cod: true, qr: false, methods: [{ id: "a", name: "eSewa" }] }).methods).toEqual([]);
  });

  it("does not count unpaid orders as sales", () => {
    expect(["awaiting_payment", "payment_check", "cancelled"].some(isSale)).toBe(false);
    expect(["new", "confirmed", "delivered"].every(isSale)).toBe(true);
  });

  it("warns about a one-time QR and a web page QR", () => {
    expect(qrWarning("00020101021226TEST")).toMatch(/one payment only/);
    expect(qrWarning("https://example.com/menu")).toMatch(/web page/);
    expect(qrWarning("00020101021126TEST")).toBe("");
  });

  it("checks the owner's settings", () => {
    const form = { cod_on: true, qr_on: true, whatsapp: " 9800000001 ", staff_confirm: false };
    expect(checkPaymentSettings(form, 1)).toEqual({ ok: true, value: { cod_on: true, qr_on: true, whatsapp: "9779800000001", staff_confirm: false } });
    expect(checkPaymentSettings(form, 0).ok).toBe(false);
    expect(checkPaymentSettings({ ...form, whatsapp: "12" }, 1).ok).toBe(false);
    expect(checkPaymentSettings({ ...form, cod_on: false, qr_on: false }, 1).ok).toBe(false);
  });

  it("checks a way to pay like the database", () => {
    const esewa = { ...EMPTY_METHOD, payee_name: " Fake Shop ", account_no: "9800000001" };
    expect(checkMethod(esewa)).toMatchObject({ ok: true, value: { payee_name: "Fake Shop" } });
    expect(checkMethod({ ...esewa, account_no: "" }).ok).toBe(false);
    expect(checkMethod({ ...esewa, account_no: "", qr_text: "FAKE-QR-TEXT" }).ok).toBe(true);
    expect(checkMethod({ ...esewa, kind: "bank" }).ok).toBe(false);
    expect(checkMethod({ ...esewa, kind: "bank", bank_name: "Fake Bank" }).ok).toBe(true);
    expect(checkMethod({ ...esewa, kind: "qr" }).ok).toBe(false);
    expect(checkMethod({ ...EMPTY_METHOD, kind: "manual" }).ok).toBe(false);
    expect(checkMethod({ ...EMPTY_METHOD, kind: "manual", instructions: "Pay at the counter" }).ok).toBe(true);
  });

  it("knows what is still to pay", () => {
    expect(amountDue({ total: "2000.00", paid_amount: "800.00", payment_status: "partially_paid" })).toBe(1200);
    expect(amountDue({ total: 2000, paid_amount: 0, paid_at: "2026-12-26", payment_status: "paid" })).toBe(0);
    expect(amountDue({ total: 2000, paid_amount: 2000, payment_status: "refunded" })).toBe(0);
    expect([cleanAmount("1,500.50"), cleanAmount("0"), cleanAmount("-5"), cleanAmount("1e5"), cleanAmount("5.123")]).toEqual([1500.5, 0, 0, 0, 0]);
  });

  it("counts only confirmed money as income", () => {
    const base = { total: 2000, paid_amount: 0, refunded_amount: 0, status: "new", payment_status: "unpaid", paid_at: null };
    expect(moneyOf(base)).toBe(0);
    expect(moneyOf({ ...base, status: "payment_check", payment_status: "payment_submitted" })).toBe(0);
    expect(moneyOf({ ...base, status: "confirmed", paid_amount: 2000, refunded_amount: 500, payment_status: "paid" })).toBe(1500);
    expect(moneyOf({ ...base, status: "confirmed", paid_amount: 800, payment_status: "partially_paid" })).toBe(800);
    expect(moneyOf({ ...base, status: "delivered", payment_method: "cod" })).toBe(2000);
    expect(moneyOf({ ...base, status: "delivered", payment_method: "whatsapp" })).toBe(0);
    expect(moneyOf({ ...base, status: "cancelled", paid_amount: 2000, payment_status: "paid" })).toBe(2000); // still in the account
    expect(moneyOf({ ...base, status: "cancelled", paid_amount: 2000, refunded_amount: 2000, payment_status: "refunded" })).toBe(0);
  });

  it("writes the WhatsApp texts", () => {
    const order = { customer_name: "Asha", order_no: 7, total: 1500, status: "ready", payment_status: "paid" };
    expect(askText(order, 1500)).toBe("Hello Asha, regarding your NIRMAAN order #7, we need to confirm your payment of NPR 1,500. Please share your transaction details or payment confirmation.");
    expect(claimText({ store: "Shop", orderNo: 7, name: "", amount: 1500, ref: "AB12", method: "eSewa" })).toBe("Hello Shop, I sent a payment for order #7.\nAmount: Rs. 1,500\nPaid with: eSewa\nTransaction number: AB12\nPlease check it.");
    expect(newsText(order, "Shop", "https://x.test/o")).toContain("your order #7 at Shop is ready.\nhttps://x.test/o");
    expect(waLink("9800000001", "a b")).toBe("https://wa.me/9779800000001?text=a%20b");
    expect(waLink("", "a")).toBe("");
  });

  it("tells the news that fits the money", () => {
    const order = { customer_name: "Asha", order_no: 7, total: 2000, status: "awaiting_payment", payment_status: "partially_paid", paid_amount: 800 };
    expect(newsText(order, "Shop", "x")).toContain("is waiting for the rest of its payment: Rs. 1,200");
    expect(newsText({ ...order, status: "confirmed" }, "Shop", "x")).toContain("is confirmed. Rs. 1,200 is still to pay.");
    expect(newsText({ ...order, status: "payment_check", payment_status: "payment_submitted" }, "Shop", "x")).toContain("we are checking your payment");
    expect(newsText({ ...order, payment_status: "refunded", paid_amount: 2000, refunded_amount: 2000, refund_off: 2000, paid_at: "x" }, "Shop", "x")).toContain("gave your money back");
    expect(newsText({ ...order, status: "new", payment_status: "unpaid" }, "Shop", "x")).toContain("was received");
  });

  it("asks again for a refund only when the order grew", () => {
    // Paid 3000, one bag less, 1000 given back: settled. One bag more: 1000 to pay.
    const order = { total: 2000, paid_amount: 3000, refunded_amount: 1000, refund_off: 0, payment_status: "paid", status: "confirmed", paid_at: "x" };
    expect(amountDue(order)).toBe(0);
    expect(amountDue({ ...order, total: 3000 })).toBe(1000);
    expect(amountDue({ ...order, total: 3000, refund_off: 1000 })).toBe(0); // the refund was a discount
  });

  it("asks for the whole order again after a deposit was given back", () => {
    expect(amountDue({ total: 2000, paid_amount: 500, refunded_amount: 500, payment_status: "refunded", paid_at: null })).toBe(2000);
    expect(amountDue({ total: 2000, paid_amount: 2000, refunded_amount: 2000, refund_off: 2000, payment_status: "refunded", paid_at: "x" })).toBe(0);
  });

  it("counts the money of an order that is not confirmed yet, and of a cancelled one until it is given back", () => {
    expect(moneyOf({ total: 2000, status: "awaiting_payment", payment_status: "payment_rejected", paid_amount: 800 })).toBe(800);
    expect(moneyOf({ total: 2000, status: "cancelled", payment_status: "partially_paid", paid_amount: 800, refunded_amount: 800 })).toBe(0);
  });

  it("calls a person for a WhatsApp order or a payment, not for an unpaid one", () => {
    const order = { status: "awaiting_payment", payment_method: "whatsapp", payment_status: "unpaid" };
    expect(needsYou(order)).toBe(true);
    expect(needsYou({ ...order, payment_method: "qr" })).toBe(false);
    expect(needsYou({ ...order, payment_status: "partially_paid" })).toBe(false);
    expect(needsYou({ ...order, status: "delivered", payment_status: "payment_submitted" })).toBe(true);
    expect(needsYou({ ...order, status: "cancelled", payment_status: "payment_submitted" })).toBe(false);
  });

  it("empties what a way to pay does not use, and saves a clean WhatsApp number", () => {
    const checked = checkMethod({ ...EMPTY_METHOD, kind: "manual", name: "Counter", payee_name: "Old", account_no: "9800000001", qr_text: "OLD-QR-TEXT", instructions: "Pay at the counter" });
    expect(checked).toMatchObject({ ok: true, value: { payee_name: "", account_no: "", qr_text: "" } });
    expect(checkPaymentSettings({ cod_on: true, qr_on: false, whatsapp: "98000-00001" }, 0)).toMatchObject({ ok: true, value: { whatsapp: "9779800000001" } });
  });

  it("makes the order page address", () => {
    expect(orderPath("my-shop", "t1")).toBe("/s/my-shop/order/t1");
  });
});
