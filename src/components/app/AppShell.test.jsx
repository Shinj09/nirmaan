import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { useShell, useShown } from "../../contexts/ShellContext.js";

const shop = { role: "owner", businesses: { id: "shop", name: "Sita Shop", slug: "sita", business_type: "retail shop" } };
const school = { role: "staff", businesses: { id: "school", name: "Hill School", slug: "hill", business_type: "school" } };
let rows = [shop, school];
let offline = false;
vi.mock("../../pageCode.js", () => ({ warmPages: () => () => {}, savesData: () => false, pageCode: { "/payments": async () => ({}), "/enquiries": async () => ({}) } }));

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
  const { business, role, ready } = useShell();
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

const life = /** @type {string[]} */ ([]);
function Tab({ name }) {
  const { business } = useShell();
  const shown = useShown();
  const [count, setCount] = useState(0);
  useEffect(() => { life.push("start " + name); return () => { life.push("stop " + name); }; }, [name]);
  return <div data-testid={name}><button onClick={() => setCount(count + 1)}>{`${name} ${count} ${business?.name ?? ""} ${shown ? "shown" : "waiting"}`}</button><Link to="/settings">leave</Link></div>;
}
const pages = Object.fromEntries(["dashboard", "orders", "payments", "enquiries"].map((name) => ["/" + name, <Tab key={name} name={name} />]));
function openTabs(/** @type {string} */ address) {
  window.history.replaceState(null, "", address);
  render(<MemoryRouter initialEntries={[address]}><Routes><Route element={<AppShell pages={pages} />}><Route path="*" element={<Page />} /></Route></Routes></MemoryRouter>);
}

describe("the bottom tabs on a phone", () => {
  beforeEach(() => { rows = [shop]; window.innerWidth = 400; life.length = 0; });
  const bar = () => screen.getByRole("navigation", { name: "Quick" });
  const here = () => bar().querySelector('[aria-current="page"]')?.textContent;
  const now = () => document.querySelector('[data-page="now"] button')?.textContent;
  const left = (/** @type {Element} */ el) => Number(/translate3d\((-?[\d.]+)px/.exec(/** @type {HTMLElement} */ (el).style.transform)?.[1] ?? NaN);
  const seam = () => /** @type {HTMLElement | null} */ (document.querySelector("[data-seam]"))?.style.visibility === "visible";
  async function swipe(/** @type {number} */ from, /** @type {number} */ to) {
    await waitFor(() => expect(document.body.textContent).toContain("Sita Shop"));
    const page = /** @type {Element} */ (document.querySelector('[data-page="now"] button') ?? screen.getByText(/^open: Sita Shop/));
    const at = (/** @type {number} */ clientX) => ({ touches: [{ clientX, clientY: 300 }] });
    fireEvent.touchStart(page, at(from));
    fireEvent.touchMove(page, at(from + Math.sign(to - from) * 20));
    fireEvent.touchMove(page, at((from + to) / 2));
    fireEvent.touchMove(page, at(to));
    const incoming = [...document.querySelectorAll('[data-page="by"]')].find((el) => Math.abs(left(el)) < window.innerWidth)?.querySelector("button")?.textContent;
    // The glass stands where the two pages meet, and only while they do.
    expect(seam()).toBe(incoming !== undefined);
    await act(async () => { fireEvent.touchEnd(page, { touches: [] }); });
    return incoming;
  }
  it("slides in the real next page, and goes back", async () => {
    openTabs("/orders");
    expect(await swipe(350, 60)).toBe("payments 0 Sita Shop waiting");
    await waitFor(() => expect(here()).toBe("Payments"));
    expect(now()).toBe("payments 0 Sita Shop shown");
    // The page that was left waits just outside the screen, for the way back.
    expect(left(/** @type {Element} */ (document.querySelector('[data-tab="/orders"]')))).toBe(-400);
    expect(seam()).toBe(false);
    expect(/** @type {HTMLElement} */ (document.querySelector('[data-page="now"]')).style.transform).toBe("");
    expect(await swipe(60, 350)).toBe("orders 0 Sita Shop waiting");
    await waitFor(() => expect(here()).toBe("Orders"));
  });
  it("keeps a page as it was left, out of reach and told that it waits", async () => {
    openTabs("/orders");
    fireEvent.click(await screen.findByText("orders 0 Sita Shop shown"));
    fireEvent.click(/** @type {Element} */ (bar().querySelector('[href="/payments"]')));
    await waitFor(() => expect(now()).toBe("payments 0 Sita Shop shown"));
    const left = document.querySelector('[data-tab="/orders"]');
    expect(left?.hasAttribute("inert")).toBe(true);
    expect(left?.querySelector("button")?.textContent).toBe("orders 1 Sita Shop waiting");
    fireEvent.click(/** @type {Element} */ (bar().querySelector('[href="/orders"]')));
    await waitFor(() => expect(now()).toBe("orders 1 Sita Shop shown"));
    expect(life.filter((x) => x.endsWith("orders"))).toEqual(["start orders"]); // never started again
  });
  it("pauses a page that was left on a wide screen", async () => {
    window.innerWidth = 1280;
    openTabs("/orders");
    await screen.findByText("orders 0 Sita Shop shown");
    fireEvent.click(/** @type {Element} */ (bar().querySelector('[href="/payments"]')));
    await waitFor(() => expect(life).toContain("stop orders"));
  });
  it("prepares the other tabs while it is quiet", async () => {
    openTabs("/orders");
    await waitFor(() => expect(life).toContain("start payments"), { timeout: 3000 });
    expect(here()).toBe("Orders");
    const waiting = /** @type {HTMLElement} */ (document.querySelector('[data-tab="/payments"]'));
    expect(waiting.dataset.page).toBe("by");
    expect(left(waiting)).toBe(400);
    expect(waiting.hasAttribute("inert")).toBe(true);
  });
  it("has one way to the menu: More in the bottom bar, or a button on top where that bar is missing", async () => {
    openTabs("/orders");
    await screen.findByText("orders 0 Sita Shop shown");
    expect(screen.queryByLabelText("Open menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByLabelText("Close menu");
    cleanup();
    openTabs("/editor");
    fireEvent.click(await screen.findByLabelText("Open menu"));
    await screen.findByLabelText("Close menu");
  });
  it("opens More after the last tab, and stays put before the first", async () => {
    openTabs("/enquiries");
    expect(await swipe(350, 60)).toBeUndefined();
    await screen.findByLabelText("Close menu");
    expect(here()).toBe("Enquiries");
    cleanup();
    openTabs("/dashboard");
    await swipe(60, 350);
    expect(here()).toBe("Overview");
  });
  it("does nothing on a page that is not a tab, or on a wide screen", async () => {
    openTabs("/settings");
    expect(await swipe(350, 60)).toBeUndefined();
    expect(here()).toBeUndefined();
    cleanup();
    window.innerWidth = 1280;
    openTabs("/orders");
    expect(await swipe(350, 60)).toBeUndefined();
    expect(here()).toBe("Orders");
  });
});
