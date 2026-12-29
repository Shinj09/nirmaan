import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useOutletContext } from "react-router-dom";

const shop = { role: "owner", businesses: { id: "shop", name: "Sita Shop", slug: "sita", business_type: "retail shop" } };
const school = { role: "staff", businesses: { id: "school", name: "Hill School", slug: "hill", business_type: "school" } };
let rows = [shop, school];

vi.mock("../../contexts/AuthContext.jsx", () => ({ useAuth: () => ({ user: { id: "me", email: "me@test.invalid" }, signOut: vi.fn() }) }));
vi.mock("./AlertsMenu.jsx", () => ({ default: () => null }));
vi.mock("./AppearanceSync.jsx", () => ({ default: () => null }));
vi.mock("../ui/FloatingAiButton.jsx", () => ({ default: () => null }));
vi.mock("../../lib/supabase.js", () => {
  const query = (/** @type {string} */ table) => {
    const q = /** @type {any} */ ({ then: (/** @type {any} */ ok) => Promise.resolve({ data: table === "memberships" ? rows : [], count: table === "admission_applications" ? 3 : 0, error: null }).then(ok) });
    for (const m of ["select", "eq", "in", "order"]) q[m] = () => q;
    return q;
  };
  return { supabase: { from: query, rpc: () => query("rpc") } };
});
const { default: AppShell } = await import("./AppShell.jsx");

function Page() {
  const { business, role, ready } = useOutletContext();
  return <p>{ready ? `open: ${business?.name ?? "none"} as ${role}` : "loading"}</p>;
}
function open(address = "/dashboard") {
  window.history.replaceState(null, "", address);
  render(<MemoryRouter initialEntries={[address]}><Routes><Route element={<AppShell />}><Route path="*" element={<Page />} /></Route></Routes></MemoryRouter>);
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  rows = [shop, school];
});

describe("AppShell with several businesses", () => {
  it("opens the first one and offers the others", async () => {
    open();
    await screen.findByText("open: Sita Shop as owner");
    expect(screen.getByLabelText("Open business").textContent).toContain("Hill School (Staff)");
  });
  it("opens the one in the address, with that role and menu, and remembers it", async () => {
    open("/orders?b=school");
    await screen.findByText("open: Hill School as staff");
    expect(screen.queryAllByText("Classes").length).toBeGreaterThan(0);
    expect(screen.queryByText("Website editor")).toBeNull();
    cleanup();
    open();
    await screen.findByText("open: Hill School as staff");
  });
  it("ignores a business they do not belong to", async () => {
    open("/dashboard?b=not-mine");
    await screen.findByText("open: Sita Shop as owner");
    expect(localStorage.getItem("nirmaan.business")).toBeNull();
  });
  it("shows the red number of new applications to a school's owner, not to its staff", async () => {
    rows = [{ ...school, role: "owner" }];
    open();
    await waitFor(() => expect(document.title).toBe("(3) NIRMAAN"));
    cleanup();
    rows = [school];
    open();
    await screen.findByText("open: Hill School as staff");
    await waitFor(() => expect(document.title).toBe("NIRMAAN"));
  });
  it("shows no switcher to someone with one business", async () => {
    rows = [shop];
    open();
    await waitFor(() => screen.getByText("open: Sita Shop as owner"));
    expect(screen.queryByLabelText("Open business")).toBeNull();
  });
});
