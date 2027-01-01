import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
// Who owes money has its own test (Credit.test.jsx).
vi.mock("../lib/supabase.js", () => ({ supabase: { rpc: (/** @type {string} */ name, /** @type {any} */ args) => (name === "credit_list" ? Promise.resolve({ data: [], error: null }) : rpc(name, args)) } }));
import Analytics from "./Analytics.jsx";

const empty = { total: 0, count: 0, before_total: 0, days: [], sources: [], methods: [], weekdays: [], hours: [], items: [], unsold: ["Soap"], billed: [], customers: 0, returning: 0, cancelled_orders: 0, no_shows: 0, enquiries: 0 };
const open = (/** @type {string} */ role) => render(
  <MemoryRouter><Routes><Route element={<Outlet context={{ business: { id: "b", name: "Shop", business_type: "retail shop" }, role, ready: true }} />}><Route path="*" element={<Analytics />} /></Route></Routes></MemoryRouter>);
afterEach(() => { cleanup(); rpc.mockReset(); });

it("asks for nothing and shows nothing to staff", () => {
  open("staff");
  expect(screen.getByText(/Only the owner and admins/)).toBeTruthy();
  expect(rpc).not.toHaveBeenCalled();
});

it("says so when nothing was sold, without a chart or a percentage", async () => {
  rpc.mockResolvedValue({ data: empty, error: null });
  open("owner");
  await screen.findByText(/No money came in during this period/);
  expect(screen.queryByText("What sells most")).toBeNull();
  expect(screen.queryByText("Not sold in this period")).toBeNull();
});

it("explains a server that does not have the books yet", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "x" } });
  open("admin");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Sales and books are not on the server yet."));
});
