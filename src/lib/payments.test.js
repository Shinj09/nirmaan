import { describe, expect, it } from "vitest";
import { checkPaymentSettings, cleanRef, isSale, orderPath, paymentOptions, qrWarning } from "./payments.js";

describe("payment helpers", () => {
  it("tidies a transaction number the way the database does", () => {
    expect(cleanRef(" ab12 cd34 ")).toBe("AB12CD34");
    expect(cleanRef("abc")).toBe("");
    expect(cleanRef("<script>")).toBe("");
    expect(cleanRef(null)).toBe("");
  });

  it("falls back to cash on delivery when the options cannot be read", () => {
    expect(paymentOptions(null)).toEqual({ cod: true, qr: false });
    expect(paymentOptions({ cod: false, qr: false })).toEqual({ cod: true, qr: false });
    expect(paymentOptions({ cod: false, qr: true })).toEqual({ cod: false, qr: true });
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
    const form = { cod_on: true, qr_on: true, qr_text: "FAKE-QR-TEXT", payee_name: " Fake Shop ", instructions: "" };
    expect(checkPaymentSettings(form)).toMatchObject({ ok: true, value: { payee_name: "Fake Shop" } });
    expect(checkPaymentSettings({ ...form, qr_text: "" }).ok).toBe(false);
    expect(checkPaymentSettings({ ...form, payee_name: " " }).ok).toBe(false);
    expect(checkPaymentSettings({ ...form, cod_on: false, qr_on: false }).ok).toBe(false);
  });

  it("makes the order page address", () => {
    expect(orderPath("my-shop", "t1")).toBe("/s/my-shop/order/t1");
  });
});
