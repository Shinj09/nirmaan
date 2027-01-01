import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Inbox, LayoutDashboard, Settings, ShoppingBag } from "lucide-react";
import Dock from "./Dock.jsx";
import { dockLayout } from "../../lib/dock.js";

const SIZE = 50;
const GROUPS = [
  { label: null, items: [{ to: "/dashboard", label: "Overview", icon: LayoutDashboard }] },
  { label: "Daily work", items: [{ to: "/orders", label: "Orders", icon: ShoppingBag, badge: /** @type {const} */ ("orders") }, { to: "/enquiries", label: "Enquiries", icon: Inbox }] },
  { label: "Account", items: [{ to: "/settings", label: "Settings", icon: Settings }] },
];
const onFindBusiness = vi.fn();
const show = (props = {}) => render(<MemoryRouter initialEntries={["/orders"]}><Dock groups={GROUPS} badges={{ orders: 3 }} onFindBusiness={onFindBusiness} {...props} /></MemoryRouter>);
const parts = () => /** @type {HTMLElement[]} */ ([...document.querySelectorAll("[data-dock-name], [data-dock-gap]")]);
const bar = () => /** @type {HTMLElement} */ (document.querySelector(".desk-dock-bar"));
const tip = () => /** @type {HTMLElement} */ (document.querySelector(".desk-dock-tip"));
const scaleOf = (/** @type {RegExp} */ name) => Number(/scale\(([\d.]+)/.exec(screen.getByLabelText(name).style.transform)?.[1] ?? 1);
const mouse = (/** @type {number} */ clientX, pointerType = "mouse") => {
  const e = new MouseEvent("pointermove", { bubbles: true, clientX });
  Object.defineProperty(e, "pointerType", { value: pointerType });
  fireEvent(bar(), e);
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function () { return parts().indexOf(/** @type {HTMLElement} */ (this)) * SIZE; });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(SIZE);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); delete document.documentElement.dataset.motion; });

it("grows the icon under the mouse most, names it, widens the bar and puts everything back", () => {
  show();
  mouse(2.5 * SIZE); // the middle of Orders: Overview, a line, Orders
  expect(scaleOf(/^Orders/)).toBe(1.65);
  expect(scaleOf(/^Enquiries/)).toBeGreaterThan(1.2);
  expect(scaleOf(/^Enquiries/)).toBeLessThan(1.65);
  expect(scaleOf(/^Settings/)).toBe(1);
  expect(tip().textContent).toBe("Orders");
  expect(tip().style.opacity).toBe("1");
  const plate = /** @type {HTMLElement} */ (document.querySelector(".desk-dock-plate"));
  expect(parseFloat(plate.style.left)).toBeLessThan(0);
  expect(parseFloat(plate.style.right)).toBeLessThan(0);
  fireEvent(bar(), new MouseEvent("pointerleave"));
  expect(parts().every((p) => p.style.transform === "")).toBe(true);
  expect(tip().style.opacity).toBe("0");
});

it("ignores a finger, and keeps still but names the icon when animations are reduced", () => {
  show();
  mouse(2.5 * SIZE, "touch");
  expect(parts().every((p) => p.style.transform === "")).toBe(true);
  document.documentElement.dataset.motion = "reduced";
  mouse(2.5 * SIZE);
  expect(scaleOf(/^Orders/)).toBe(1);
  expect(tip().textContent).toBe("Orders");
});

it("has every page and button, with the open page and new work marked", () => {
  show();
  expect(screen.getByRole("link", { name: "Orders, 3 new" }).getAttribute("aria-current")).toBe("page");
  expect(screen.queryByRole("button", { name: /Switch business/ })).toBeNull();
  const last = () => screen.getAllByRole("link").at(-1)?.getAttribute("aria-label");
  expect(last()).toBe("Settings");
  expect(screen.queryByLabelText(/Log out|Customise/)).toBeNull();
  cleanup();
  show({ manyBusinesses: true, businessName: "Bag House" });
  fireEvent.click(screen.getByRole("button", { name: "Switch business (now Bag House)" }));
  expect(onFindBusiness).toHaveBeenCalledOnce();
});

it("keeps the place under the mouse under the mouse, with no gaps or overlaps between icons", () => {
  const row = Array.from({ length: 12 }, (_, i) => ({ left: i * SIZE, width: SIZE, grows: i !== 4 }));
  for (let x = 0; x <= 12 * SIZE; x += 7) {
    const { places, left, right } = dockLayout(row, x);
    const edges = places.map((p, i) => { const mid = row[i].left + SIZE / 2 + p.shift; return [mid - (SIZE * p.scale) / 2, mid + (SIZE * p.scale) / 2]; });
    edges.slice(1).forEach(([from], i) => expect(from).toBeCloseTo(edges[i][1], 6));
    expect(edges[0][0]).toBeCloseTo(-left, 6);
    expect(edges[11][1]).toBeCloseTo(12 * SIZE + right, 6);
    const i = Math.min(11, Math.floor(x / SIZE));
    expect(edges[i][0] + (x / SIZE - i) * (edges[i][1] - edges[i][0])).toBeCloseTo(x, 6);
  }
});
