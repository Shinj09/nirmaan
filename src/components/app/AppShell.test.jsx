import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useOutletContext } from "react-router-dom";

const shop = { role: "owner", businesses: { id: "shop", name: "Sita Shop", slug: "sita", business_type: "retail shop" } };
const school = { role: "staff", businesses: { id: "school", name: "Hill School", slug: "hill", business_type: "school" } };
let rows = [shop, school];
let offline = false;
vi.mock("../../pageCode.js", () => ({ warmPages: () => () => {} }));

vi.mock("../../contexts/AuthContext.jsx", () => ({ useAuth: () => ({ user: { id: "me", email: "me@test.invalid" }, signOut: vi.fn() }) }));
vi.mock("./AlertsMenu.jsx", () => ({ default: () => null }));
vi.mock("./AppearanceSync.jsx", () => ({ default: () => null }));
vi.mock("../ui/FloatingAiButton.jsx", () => ({ default: () => null }));
vi.mock("../../lib/supabase.js", () => {
  const query = (/** @type {string} */ table) => {
    const q = /** @type {any} */ ({ then: (/** @type {any} */ ok) => Promise.resolve({ data: table === "memberships" ? rows : [], count: table === "admission_applications" ? 3 : 0, error: table === "memberships" && offline ? { message: "offline" } : null }).then(ok) });
    for (const m of ["select", "eq", "or", "in", "order", "maybeSingle"]) q[m] = () => q;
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
  offline = false;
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
  it("starts with the remembered business, then shows what the database says", async () => {
    localStorage.setItem("nirmaan.workspace", JSON.stringify({ who: "me", rows: [{ ...shop, businesses: { ...shop.businesses, name: "Old name" } }] }));
    open();
    expect(screen.getByText("open: Old name as owner")).toBeTruthy();
    await screen.findByText("open: Sita Shop as owner");
  });
  it("keeps the remembered business when the connection fails", async () => {
    localStorage.setItem("nirmaan.workspace", JSON.stringify({ who: "me", rows: [shop] }));
    offline = true;
    rows = [];
    open();
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.getByText("open: Sita Shop as owner")).toBeTruthy();
  });
  it("closes a remembered business they no longer belong to, and ignores another person's", async () => {
    localStorage.setItem("nirmaan.workspace", JSON.stringify({ who: "me", rows: [shop] }));
    rows = [];
    open();
    await screen.findByText("open: none as null");
    cleanup();
    localStorage.setItem("nirmaan.workspace", JSON.stringify({ who: "someone-else", rows: [shop] }));
    open();
    expect(screen.getByText("loading")).toBeTruthy();
  });
});

describe("swiping between the bottom tabs", () => {
  beforeEach(() => { rows = [shop]; window.innerWidth = 400; });
  const here = () => screen.getByRole("navigation", { name: "Quick" }).querySelector('[aria-current="page"]')?.textContent;
  async function swipe(/** @type {number} */ from, /** @type {number} */ to) {
    const page = await screen.findByText("open: Sita Shop as owner");
    const at = (/** @type {number} */ clientX) => ({ touches: [{ clientX, clientY: 300 }] });
    fireEvent.touchStart(page, at(from));
    fireEvent.touchMove(page, at((from + to) / 2));
    fireEvent.touchMove(page, at(to));
    const panel = screen.queryByTestId("incoming-tab")?.textContent;
    await act(async () => { fireEvent.touchEnd(page, { touches: [] }); });
    return panel;
  }
  it("goes to the next tab and back", async () => {
    open("/orders");
    expect(await swipe(350, 60)).toBe("Payments");
    await waitFor(() => expect(here()).toBe("Payments"));
    expect(screen.queryByTestId("incoming-tab")).toBeNull();
    expect(await swipe(60, 350)).toBe("Orders");
    await waitFor(() => expect(here()).toBe("Orders"));
  });
  it("opens More after the last tab, and stays put before the first", async () => {
    open("/enquiries");
    expect(await swipe(350, 60)).toBeUndefined();
    await screen.findByLabelText("Close menu");
    expect(here()).toBe("Enquiries");
    cleanup();
    open("/dashboard");
    await swipe(60, 350);
    expect(here()).toBe("Overview");
  });
  it("does nothing on a page that is not a tab, or on a wide screen", async () => {
    open("/settings");
    expect(await swipe(350, 60)).toBeUndefined();
    expect(here()).toBeUndefined();
    cleanup();
    window.innerWidth = 1280;
    open("/orders");
    expect(await swipe(350, 60)).toBeUndefined();
    expect(here()).toBe("Orders");
  });
});
