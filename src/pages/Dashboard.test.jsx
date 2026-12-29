import { render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ unpaid: 0, open: false, pay: /** @type {any} */ (null) }));
vi.mock("../contexts/AuthContext.jsx", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("../lib/supabase.js", () => ({
  supabase: {
    from: (/** @type {string} */ table) => {
      let unpaid = false;
      const answer = () => (table === "booking_settings" ? { data: { is_open: db.open } }
        : table === "payment_settings" ? { data: db.pay }
        : table === "orders" ? { data: [], count: unpaid ? db.unpaid : 0 } : { data: null, count: 0 });
      /** @type {any} */
      const query = { then: (/** @type {any} */ ok) => Promise.resolve(answer()).then(ok) };
      for (const step of ["select", "neq", "or", "gte", "order", "limit", "maybeSingle"]) query[step] = () => query;
      query.eq = (/** @type {string} */ column, /** @type {string} */ value) => { if (column === "status") unpaid = value === "awaiting_payment"; return query; };
      return query;
    },
  },
}));
import Dashboard from "./Dashboard.jsx";

const show = (/** @type {any} */ business, newBookings = 0) => render(
  <MemoryRouter>
    <Routes>
      <Route element={<Outlet context={{ business: { id: "b1", name: "Test", slug: "test", modules: {}, ...business }, ready: true, role: "owner", newOrders: 0, newBookings, refreshBusiness: () => {} }} />}>
        <Route path="*" element={<Dashboard />} />
      </Route>
    </Routes>
  </MemoryRouter>,
);
const salon = { industry_id: "salon", business_type: "beauty salon" };

beforeEach(() => {
  db.unpaid = 0;
  db.open = false;
  db.pay = null;
  // The counting numbers wait until they are on screen; jsdom has no screen.
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
});

describe("the overview", () => {
  it("shows a salon its booking requests, with a link", async () => {
    db.open = true;
    show(salon, 2);
    const caption = await screen.findByText("Waiting for your answer");
    expect(caption.closest("a")?.getAttribute("href")).toBe("/bookings");
  });
  it("tells a salon to open online booking, in a salon's words", async () => {
    show(salon);
    expect(await screen.findByText("Online booking is closed")).toBeTruthy();
    expect(screen.getByText("Add your services and open online booking")).toBeTruthy();
    expect(screen.getByText("Add a product or service")).toBeTruthy();
    expect(screen.queryByText(/menu item|tables/i)).toBeNull();
  });
  it("keeps the words of a restaurant, without bookings", async () => {
    show({ industry_id: "restaurant", business_type: "restaurant" });
    expect(await screen.findByText("Add your menu items")).toBeTruthy();
    expect(screen.getByText("Add a menu item")).toBeTruthy();
    expect(screen.getByText("For tables and the door")).toBeTruthy();
    expect(screen.queryByText("Booking requests")).toBeNull();
  });
  it("reminds the owner to add how customers pay, until that is decided", async () => {
    show(salon);
    expect((await screen.findByText("Add how customers pay you")).closest("a")?.getAttribute("href")).toBe("/settings#payments");
    expect(screen.getByText("Add how customers pay you").className).not.toContain("line-through");
  });
  it("ticks it off once the payment options were saved", async () => {
    db.pay = { business_id: "b1" };
    show(salon);
    expect((await screen.findByText("Add how customers pay you")).className).toContain("line-through");
  });
  it("mentions orders that nobody agreed or paid yet", async () => {
    db.unpaid = 3;
    show(salon);
    expect(await screen.findByText("3 more not agreed or paid yet")).toBeTruthy();
  });
});
