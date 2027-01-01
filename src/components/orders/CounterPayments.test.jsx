import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase.js", () => ({ supabase: { rpc } }));
import CounterPayments from "./CounterPayments.jsx";

const row = (/** @type {object} */ more) => ({ id: crypto.randomUUID(), kind: "full", sale_nos: [3], day: "2027-01-02", at: "2027-01-02T10:00:00Z", method: "cash", amount: 200, customer: "", note: "Table 1", by_name: "Ram", still_owed: 0, ...more });
afterEach(() => { cleanup(); rpc.mockReset(); });

it("tells whole payments, first parts and paid back credit apart", async () => {
  rpc.mockResolvedValue({ data: [row({ kind: "back", sale_nos: [1, 2], customer: "Hari", amount: 30 }), row({ kind: "part", customer: "Gita", still_owed: 150 }), row({})], error: null });
  render(<CounterPayments business={{ id: "b" }} />);
  await screen.findByText("Credit paid back");
  expect(screen.getByText(/Sale no. 1, 2/)).toBeTruthy();
  expect(screen.getByText("Nothing open any more")).toBeTruthy();
  expect(screen.getByText("Rs. 150 still open")).toBeTruthy();
  expect(screen.getByText("Paid")).toBeTruthy();
  expect(screen.queryByText("Next")).toBeNull();
});

it("goes to the next page", async () => {
  rpc.mockResolvedValue({ data: Array.from({ length: 21 }, () => row({})), error: null });
  render(<CounterPayments business={{ id: "b" }} />);
  fireEvent.click(await screen.findByText("Next"));
  await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("counter_payments", { p_business: "b", p_offset: 20 }));
});
