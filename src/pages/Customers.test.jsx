import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { contactSummary, lastSeen } from "../lib/customers.js";

const rpc = vi.fn();
vi.mock("../lib/supabase.js", () => ({ supabase: { rpc: (...a) => rpc(...a) } }));
const { default: Customers } = await import("./Customers.jsx");

const sita = { phone_key: "9800000001", name: "Sita", phone: "9800000001", email: "", note: "", saved: false, orders: 2, bookings: 0, enquiries: 1, spent: 1500, last_at: "2026-12-01T06:00:00Z", total: 31 };
let answers;
function open(role = "owner", business_type = "retail shop") {
  const context = { business: { id: "b1", business_type }, role, ready: true };
  render(<MemoryRouter initialEntries={["/customers"]}><Routes><Route element={<Outlet context={context} />}><Route path="/customers" element={<Customers />} /></Route></Routes></MemoryRouter>);
}
const calls = (name) => rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1]);

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  answers = { customer_list: { data: [sita] }, customer_history: { data: [{ kind: "order", id: "o1", at: "2026-12-01T06:00:00Z", label: "#7", status: "delivered", amount: 900 }] }, save_customer: {}, forget_customer: {} };
  rpc.mockImplementation(async (name) => ({ data: null, error: null, ...answers[name] }));
});

describe("Customers", () => {
  it.each([["staff", "retail shop"], ["owner", "school"]])("asks the database nothing for %s of a %s", async (role, type) => {
    open(role, type);
    await Promise.resolve();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("shows a customer, the history and adds a note without changing the phone number", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Sita/ }));
    expect(await screen.findByText("Order #7")).toBeTruthy();
    expect(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href")).toBe("https://wa.me/9779800000001");
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    expect(screen.queryByLabelText("Phone")).toBeNull();
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Mornings" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls("save_customer")).toEqual([{ p_business_id: "b1", p_name: "Sita", p_phone: "9800000001", p_email: "", p_note: "Mornings", p_new: false }]));
    await waitFor(() => expect(calls("customer_list")).toHaveLength(2));
  });

  it("keeps the form open when the number is already saved", async () => {
    answers.save_customer = { error: { code: "22023", message: "This phone number is already in your list." } };
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Add a customer" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Gita" } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9800000001" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("This phone number is already in your list.");
    expect(calls("save_customer")[0].p_new).toBe(true);
  });

  it("loads more without showing anybody twice", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Show 30 more" }));
    await waitFor(() => expect(calls("customer_list")[1]?.p_offset).toBe(1));
    expect(screen.getAllByRole("button", { name: /Sita/ })).toHaveLength(1);
  });

  it("says so when the server is older than the app", async () => {
    answers.customer_list = { error: { code: "PGRST202", message: "x" } };
    open();
    expect(await screen.findByText("The customer list is not on the server yet.")).toBeTruthy();
  });

  it("describes contacts in words", () => {
    expect(contactSummary(sita)).toBe("2 orders · 1 enquiry");
    expect(contactSummary({ orders: 0, bookings: 0, enquiries: 0 })).toBe("Added by hand");
    expect(lastSeen("2026-12-31T06:00:00Z", Date.parse("2026-12-29T00:00:00Z"))).toBe("Coming 31 Dec 2026");
  });
});
