import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ rpc: vi.fn(), setup: /** @type {any} */ (null), bills: /** @type {any[]} */ ([]), products: /** @type {any[]} */ ([]) }));
vi.mock("../../lib/supabase.js", () => ({ supabase: {
  rpc: api.rpc,
  from: (/** @type {string} */ table) => {
    const answer = { data: table === "table_setup" ? api.setup : table === "table_bills" ? api.bills : api.products, error: null };
    /** @type {any} */ const q = { then: (/** @type {any} */ ok) => Promise.resolve(answer).then(ok) };
    for (const f of ["select", "eq", "order", "limit", "maybeSingle"]) q[f] = () => q;
    return q;
  },
} }));
import Tables from "./Tables.jsx";

function Page({ isAdmin = true }) {
  const [table, setTable] = useState(0);
  return <Tables business={{ id: "b" }} isAdmin={isAdmin} table={table} onTable={setTable} />;
}
const momo = { id: "i1", name: "Momo", unit_price: 150, quantity: 2, added_by_name: "Ram", created_at: "2027-01-01T10:00:00Z" };
const bill = () => ({ id: "bill", table_no: 2, opened_at: new Date().toISOString(), table_items: [momo] });
beforeEach(() => {
  api.rpc.mockReset().mockResolvedValue({ data: 7, error: null });
  Object.assign(api, { setup: { tables: 4 }, bills: [], products: [{ id: "p1", name: "Momo", price: 150, product_variants: [] }, { id: "p2", name: "Tea", price: 30, product_variants: [] }] });
});
afterEach(cleanup);

it("asks the owner for the number of tables, and refuses nonsense", async () => {
  api.setup = null;
  render(<Page />);
  const box = await screen.findByLabelText("How many tables do you have?");
  fireEvent.change(box, { target: { value: "0" } });
  fireEvent.click(screen.getByText("Show my tables"));
  expect(screen.getByRole("alert").textContent).toMatch(/1 to 200/);
  expect(api.rpc).not.toHaveBeenCalled();
  fireEvent.change(box, { target: { value: "12" } });
  fireEvent.click(screen.getByText("Show my tables"));
  await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("set_tables", { p_business: "b", p_tables: 12 }));
});

it("lets staff use the tables but not change their number", async () => {
  render(<Page isAdmin={false} />);
  await screen.findByText("Table 4");
  expect(screen.queryByText("Number of tables")).toBeNull();
});

it("adds what was tapped only after saving", async () => {
  render(<Page />);
  fireEvent.click(await screen.findByText("Table 3"));
  const tea = await screen.findByRole("button", { name: /^Tea/ });
  fireEvent.click(tea);
  fireEvent.click(tea);
  expect(api.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/Add to table 3 · Rs. 60/));
  await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(1));
  const [name, args] = api.rpc.mock.calls[0];
  expect(name).toBe("add_to_table");
  expect(args).toMatchObject({ p_table: 3, p_items: [{ id: "p2", quantity: "2" }] });
});

it("closes a table as paid with the total that was on the screen", async () => {
  api.bills = [bill()];
  render(<Page />);
  fireEvent.click(await screen.findByText("Table 2"));
  fireEvent.click(await screen.findByText("Mark paid"));
  fireEvent.click(screen.getByText("Cash"));
  await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("settle_table", expect.objectContaining({ p_bill: "bill", p_method: "cash", p_total: 300 })));
  await screen.findByText("Table 2 is free. Sale no. 7, Rs. 300.");
});

it("needs a name for credit", async () => {
  api.bills = [bill()];
  render(<Page />);
  fireEvent.click(await screen.findByText("Table 2"));
  fireEvent.click(await screen.findByText("Credit"));
  fireEvent.click(screen.getByText("Save as credit"));
  expect(screen.getByRole("alert").textContent).toMatch(/name/);
  expect(api.rpc).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Who pays later"), { target: { value: "Hari" } });
  fireEvent.click(screen.getByText("Save as credit"));
  await screen.findByText("Table 2 is free. Hari owes Rs. 300.");
  expect(api.rpc.mock.calls[0][1]).toMatchObject({ p_method: "credit", p_customer: "Hari" });
});

it("takes a part now and leaves the rest on credit", async () => {
  api.bills = [bill()];
  render(<Page />);
  fireEvent.click(await screen.findByText("Table 2"));
  fireEvent.click(await screen.findByText("Part paid"));
  fireEvent.change(screen.getByLabelText("Who pays the rest later"), { target: { value: "Hari" } });
  fireEvent.change(screen.getByLabelText("Paid now (Rs.)"), { target: { value: "300" } });
  fireEvent.click(screen.getByText("Save"));
  expect(screen.getByRole("alert").textContent).toMatch(/whole amount/);
  expect(api.rpc).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Paid now (Rs.)"), { target: { value: "120.50" } });
  expect(screen.getByText("Rs. 179.50 stays on credit")).toBeTruthy();
  fireEvent.click(screen.getByText("Save"));
  await screen.findByText("Table 2 is free. Rs. 120.50 paid, Hari owes Rs. 179.50.");
  expect(api.rpc.mock.calls[0][1]).toMatchObject({ p_method: "credit", p_total: 300, p_paid: 120.5, p_paid_method: "cash" });
});
