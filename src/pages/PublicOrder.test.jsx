import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PublicOrder, { orderNews } from "./PublicOrder.jsx";

const api = vi.hoisted(() => ({ order: /** @type {any} */ (null), publicRpc: vi.fn(), publicFunction: vi.fn(), publicUpload: vi.fn() }));
vi.mock("../lib/publicApi.js", () => api);
vi.mock("../utils/prepareImage.js", () => ({ validateImageFile: () => "", prepareImage: async () => new Blob(["x"], { type: "image/webp" }) }));
vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AA" } }));

const TOKEN = "11111111-1111-4111-8111-111111111111";
const base = {
  store: "Fake Shop", slug: "shop", phone: "9800000001", order_no: 7, status: "awaiting_payment", payment: "qr", paid: false, payment_status: "unpaid", paid_amount: 0, refunded_amount: 0, due: 2000, total: 2000,
  whatsapp: "9800000001", claim: null, tries_left: 5, expired: false, hold_until: null, items: [{ name: "Bag", quantity: 2, total: 2000 }],
  pay: { methods: [{ id: "m1", kind: "bank", name: "Bank", payee: "Fake Shop", account: "00112233", bank: "Fake Bank", branch: "Patan", qr: "", instructions: "" }, { id: "m2", kind: "esewa", name: "eSewa", payee: "Fake Shop", account: "9800000001", bank: "", branch: "", qr: "FAKE-QR-TEXT", instructions: "" }] },
};
function open(order, method) {
  api.order = order;
  render(<MemoryRouter initialEntries={[{ pathname: "/s/shop/order/" + TOKEN, state: { name: "Asha", method } }]}><Routes><Route path="/s/:slug/order/:token" element={<PublicOrder />} /></Routes></MemoryRouter>);
}
beforeEach(() => {
  api.publicRpc.mockReset().mockImplementation(async (name) => (name === "order_page" ? { data: api.order, error: null } : { data: { ok: true }, error: null }));
  api.publicUpload.mockReset().mockResolvedValue(true);
  api.publicFunction.mockReset();
});

it("shows the ways to pay and sends a number, amount and screenshot as a claim", async () => {
  open(base);
  expect(await screen.findByText("00112233")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "eSewa" }));
  expect(await screen.findByRole("img", { name: "Payment QR of Fake Shop" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "I have paid" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter the transaction number or add a screenshot");
  fireEvent.change(screen.getByLabelText(/Transaction number/), { target: { value: "ab12 cd34" } });
  fireEvent.change(screen.getByLabelText(/Add a screenshot/), { target: { files: [new File(["x"], "pay.png", { type: "image/png" })] } });
  fireEvent.change(screen.getByLabelText(/Amount you paid/), { target: { value: "800" } });
  fireEvent.click(screen.getByRole("button", { name: "I have paid" }));
  await waitFor(() => expect(api.publicRpc).toHaveBeenCalledWith("submit_payment", { p_token: TOKEN, p_ref: "AB12CD34", p_amount: 800, p_method: "m2", p_note: "", p_proof: expect.stringMatching(new RegExp("^" + TOKEN + "/[0-9a-f-]{36}\\.webp$")) }));
  expect(api.publicFunction).toHaveBeenCalledWith("notify-enquiry", { order: TOKEN });
});

it("sends nothing when the picture did not arrive", async () => {
  api.publicUpload.mockResolvedValue(false);
  open(base);
  fireEvent.change(await screen.findByLabelText(/Add a screenshot/), { target: { files: [new File(["x"], "pay.png", { type: "image/png" })] } });
  fireEvent.click(screen.getByRole("button", { name: "I have paid" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("The picture could not be sent");
  expect(api.publicRpc.mock.calls.some(([name]) => name === "submit_payment")).toBe(false);
});

it("never calls a sent payment confirmed, and offers WhatsApp with the text ready", async () => {
  open({ ...base, status: "payment_check", payment_status: "payment_submitted", pay: null, claim: { amount: 2000, ref: "AB12", method: "eSewa", picture: true, status: "sent", reason: "" } });
  expect(await screen.findByText(/Your order is not confirmed yet/)).toBeInTheDocument();
  expect(decodeURIComponent(screen.getByRole("link", { name: /Tell the store on WhatsApp/ }).getAttribute("href") ?? "")).toContain("order #7.\nName: Asha\nAmount: Rs. 2,000");
});

it("shows why a payment was rejected and lets the customer send it again", async () => {
  open({ ...base, payment_status: "payment_rejected", claim: { amount: 2000, ref: "AB12", method: "", picture: false, status: "rejected", reason: "Incorrect amount" } });
  expect(await screen.findByText("Incorrect amount")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "I have paid" })).toBeInTheDocument();
});

it("has a message for every step", () => {
  const title = (o) => orderNews({ ...base, ...o })[0];
  expect(title({})).toBe("Waiting for your payment");
  expect(title({ payment_status: "verification_pending", status: "payment_check" })).toBe("The store is checking your payment");
  expect(title({ payment_status: "partially_paid", paid_amount: 800 })).toBe("Part of your payment arrived");
  expect(title({ payment_status: "paid", paid: true, status: "new" })).toBe("Payment confirmed");
  expect(["confirmed", "preparing", "ready", "delivered"].map((status) => title({ status, paid: true, payment_status: "paid" }))).toEqual(["Order confirmed", "Being prepared", "Ready", "Completed"]);
  expect(title({ payment_status: "refunded", status: "confirmed" })).toBe("Money given back");
  expect(title({ status: "cancelled" })).toBe("Order cancelled");
});

it("sends a customer without tries left to the store", async () => {
  open({ ...base, tries_left: 0 });
  expect(await screen.findByText(/as often as this page allows/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "I have paid" })).toBeNull();
  expect(screen.getByRole("link", { name: /Message the store/ }).getAttribute("href")).toContain("https://wa.me/9779800000001");
});

it("shows how to pay at once after a rejected payment of a WhatsApp order", async () => {
  open({ ...base, payment: "whatsapp", payment_status: "payment_rejected", claim: { amount: 2000, ref: "AB12", method: "eSewa", picture: false, status: "rejected", reason: "Incorrect amount" } });
  expect(await screen.findByText("Incorrect amount")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "I have paid" })).toBeInTheDocument();
  expect(screen.queryByText(/One more step/)).toBeNull();
});

it("shows the reason of a rejected payment also when the order was cancelled", async () => {
  open({ ...base, status: "cancelled", payment_status: "payment_rejected", pay: null, claim: { amount: 2000, ref: "AB12", method: "eSewa", picture: false, status: "rejected", reason: "Payment not received" } });
  expect(await screen.findByText("Payment not received")).toBeInTheDocument();
});

it("corrects a payment starting from what was sent", async () => {
  open({ ...base, status: "payment_check", payment_status: "payment_submitted", pay: null, claim: { amount: 500, ref: "AB12", method: "eSewa", picture: false, status: "sent", reason: "" } });
  fireEvent.click(await screen.findByRole("button", { name: /Send it again/ }));
  expect(screen.getByLabelText(/Amount you paid/)).toHaveValue("500");
  expect(screen.getByLabelText(/Transaction number/)).toHaveValue("AB12");
});

it("asks for no more money for a cancelled order, or for one that is paid", async () => {
  open({ ...base, status: "cancelled", payment_status: "refunded", paid_amount: 500, refunded_amount: 500, pay: null });
  expect(await screen.findByText("Order cancelled")).toBeInTheDocument();
  expect(screen.queryByText("Still to pay")).toBeNull();
  expect(orderNews({ ...base, payment_status: "paid", paid: true, due: 0 })[0]).toBe("Payment confirmed");
});

it("opens on the way to pay that was chosen at checkout", async () => {
  open(base, "m2");
  expect(await screen.findByRole("radio", { name: "eSewa" })).toBeChecked();
});

it("falls back to the first one when that way to pay is gone", async () => {
  open(base, "gone");
  expect(await screen.findByRole("radio", { name: "Bank" })).toBeChecked();
});
