import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase.js", () => ({ supabase: { rpc } }));
import Credit from "./Credit.jsx";

const rows = [{ sale_id: "s1", sale_no: 4, sold_on: "2027-01-01", customer: "Hari", phone: "", note: "Table 2", total: 300, still_owed: 300 }, { sale_id: "s2", sale_no: 9, sold_on: "2027-01-02", customer: "Hari", phone: "", note: "", total: 50, still_owed: 50 }];
afterEach(() => { cleanup(); rpc.mockReset(); });

it("shows who owes how much and writes a part payment down", async () => {
  rpc.mockImplementation((name) => Promise.resolve({ data: name === "credit_list" ? rows : null, error: null }));
  render(<Credit business={{ id: "b" }} always />);
  await screen.findByText("Hari");
  expect(screen.getAllByText("Rs. 350").length).toBe(2);
  fireEvent.click(screen.getByText("Paid back"));
  fireEvent.change(screen.getByLabelText("Amount (Rs.)"), { target: { value: "400" } });
  fireEvent.click(screen.getByText("Cash"));
  expect(rpc).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Amount (Rs.)"), { target: { value: "320" } });
  fireEvent.click(screen.getByText("Cash"));
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("collect_credit", expect.objectContaining({ p_sales: ["s1", "s2"], p_amount: 320, p_method: "cash" })));
});

it("stays away when nobody owes anything, except in restaurants", async () => {
  rpc.mockResolvedValue({ data: [], error: null });
  const { container } = render(<Credit business={{ id: "b" }} always={false} />);
  await waitFor(() => expect(rpc).toHaveBeenCalled());
  expect(container.textContent).toBe("");
  render(<Credit business={{ id: "b" }} always />);
  await screen.findByText(/^Nobody\./);
});
