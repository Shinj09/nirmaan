import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import Payments from "./Payments.jsx";

const db = vi.hoisted(() => ({ rows: {}, staffConfirm: true, rpc: vi.fn(async () => ({ data: null, error: null })), asked: [] }));
vi.mock("../lib/supabase.js", () => ({
  supabase: {
    from(table) {
      const q = /** @type {any} */ ({ table });
      for (const f of ["select", "eq", "in", "is", "order", "limit", "range"]) q[f] = (...a) => { db.asked.push([table, f, ...a]); return q; };
      q.maybeSingle = async () => ({ data: { staff_confirm: db.staffConfirm }, error: null });
      q.then = (ok, bad) => Promise.resolve({ data: db.rows[table] ?? [], error: null }).then(ok, bad);
      return q;
    },
    rpc: db.rpc,
    storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://files.test/proof" } }) }) },
  },
}));

const order = { id: "o1", order_no: 7, customer_name: "Asha", customer_phone: "9800000001", total: 2000, status: "payment_check", payment_method: "qr", payment_status: "payment_submitted", paid_amount: 0, refunded_amount: 0, paid_at: null, created_at: "2026-12-29T05:00:00Z", order_items: [{ name: "Bag", quantity: 2, line_total: 2000 }] };
const claim = { id: "c1", claimed_amount: 2000, verified_amount: null, method_name: "eSewa", ref: "AAAA1111", note: "", proof_path: "t/p.webp", status: "sent", reason: "", decided_by_name: "", decided_at: null, created_at: "2026-12-29T05:10:00Z", order };

function open(role = "owner") {
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={{ business: { id: "b1", name: "Shop", business_type: "retail shop" }, role, ready: true }} />}>
          <Route path="*" element={<Payments />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  db.rows = { payment_submissions: [claim] };
  db.staffConfirm = true;
  db.asked = [];
  db.rpc.mockClear();
});

it("shows a claim, marks it as being checked and loads the screenshot only when opened", async () => {
  open();
  const row = await screen.findByRole("button", { name: /Order #7/ });
  expect(screen.queryByRole("img")).toBeNull();
  fireEvent.click(row);
  expect(await screen.findByRole("img", { name: /Screenshot of the payment/ })).toHaveAttribute("src", "https://files.test/proof");
  expect(db.rpc).toHaveBeenCalledWith("start_payment_check", { p_submission: "c1" });
  expect(screen.getByRole("link", { name: /Ask on WhatsApp/ }).getAttribute("href")).toContain("https://wa.me/9779800000001?text=Hello%20Asha");
});

it("confirms a part, without the order", async () => {
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Order #7/ }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm payment" }));
  const amount = screen.getByLabelText("Amount that arrived (Rs.)");
  expect(amount).toHaveValue("2000");
  fireEvent.change(amount, { target: { value: "800" } });
  expect(screen.getByText(/Rs. 1,200 will still be open/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.submit(amount.closest("form"));
  await waitFor(() => expect(db.rpc).toHaveBeenCalledWith("verify_payment", { p_submission: "c1", p_amount: 800, p_confirm: false }));
});

it("rejects with a reason, and keeps the window open when the database refuses", async () => {
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Order #7/ }));
  fireEvent.click(screen.getByRole("button", { name: "Reject" }));
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Incorrect amount" } });
  db.rpc.mockResolvedValueOnce({ data: null, error: /** @type {any} */ ({ message: "This payment was already answered." }) });
  fireEvent.click(screen.getByRole("button", { name: "Reject payment" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("already answered");
  expect(db.rpc).toHaveBeenLastCalledWith("reject_payment", { p_submission: "c1", p_reason: "Incorrect amount" });
});

it("asks for nothing when staff may not check payments", async () => {
  db.staffConfirm = false;
  open("staff");
  expect(await screen.findByText(/Only the owner and admins check payments/)).toBeInTheDocument();
  expect(db.asked.some(([table]) => table === "payment_submissions")).toBe(false);
});

it("reads one page at a time", async () => {
  db.rows.payment_submissions = Array.from({ length: 21 }, (_, i) => ({ ...claim, id: "c" + i, order: { ...order, order_no: i + 1 } }));
  open();
  expect(await screen.findAllByRole("button", { name: /^Order #/ })).toHaveLength(20);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(db.asked).toContainEqual(["payment_submissions", "range", 20, 40]));
});

it("does not offer to confirm the payment of a cancelled order", async () => {
  db.rows.payment_submissions = [{ ...claim, order: { ...order, status: "cancelled" } }];
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Order #7.*Cancelled/ }));
  expect(screen.getByText(/This order is cancelled/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Confirm payment" })).toBeNull();
  expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
});

it("lists all confirmed money, also cash and money given back", async () => {
  const paid = { ...order, status: "confirmed", payment_status: "paid", paid_amount: 2000, refunded_amount: 500 };
  db.rows.order_payments = [
    { id: "p2", amount: -500, method: "bank", note: "Broken", created_by_name: "Owner", received_at: "2026-12-29T07:00:00Z", order: paid, claim: null },
    { id: "p1", amount: 2000, method: "cash", note: "", created_by_name: "Owner", received_at: "2026-12-29T06:00:00Z", order: paid, claim: null },
  ];
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Confirmed" }));
  expect(await screen.findByRole("button", { name: /Broken.*Rs. 500.*Given back/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Cash.*Rs. 2,000.*Confirmed/ }));
  expect(screen.queryByRole("link", { name: /Ask on WhatsApp/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Payment received" })).toBeNull();
});
