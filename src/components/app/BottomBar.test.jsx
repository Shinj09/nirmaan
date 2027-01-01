import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { motionValue } from "motion/react";
import BottomBar from "./BottomBar.jsx";

const icon = () => null;
const tabs = ["Overview", "Orders", "Payments", "Enquiries"].map((label) => ({ label, to: "/" + label.toLowerCase(), icon }));
const onOpen = vi.fn();
const onMore = vi.fn();
/** @type {HTMLElement} */ let bar;
// jsdom knows no pointer events, so mouse events carry their names.
const point = (/** @type {string} */ type, /** @type {number} */ x, y = 770) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.assign(e, {}); Object.defineProperties(e, { pointerId: { value: 1 }, isPrimary: { value: true } });
  fireEvent(bar, e);
};

beforeEach(() => {
  vi.useFakeTimers();
  onOpen.mockClear();
  onMore.mockClear();
  render(<MemoryRouter><BottomBar tabs={tabs} badges={{}} marker={motionValue(0)} marked={false} onOpen={onOpen} onMore={onMore} /></MemoryRouter>);
  bar = screen.getByRole("navigation", { name: "Quick" });
  bar.getBoundingClientRect = () => /** @type {any} */ ({ left: 0, top: 740, width: 400, height: 64 });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("BottomBar", () => {
  it("leaves a quick tap to the link", () => {
    point("pointerdown", 120);
    act(() => { vi.advanceTimersByTime(80); });
    point("pointerup", 120);
    expect(bar.dataset.dock).toBeUndefined();
    expect(onOpen).not.toHaveBeenCalled();
  });
  it("raises the icons under a held finger and opens the one where it lets go", () => {
    point("pointerdown", 40);
    act(() => { vi.advanceTimersByTime(200); });
    expect(bar.dataset.dock).toBe("on");
    point("pointermove", 200);
    const size = [...bar.querySelectorAll(".dock-icon")].map((el) => Number(/scale\((.+)\)/.exec(/** @type {HTMLElement} */ (el).style.transform)?.[1]));
    expect(Math.max(...size)).toBe(size[2]);
    expect(bar.querySelector(".dock-tip")?.textContent).toBe("Payments");
    point("pointerup", 200);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(2);
    expect(bar.dataset.dock).toBeUndefined();
    expect(/** @type {HTMLElement} */ (bar.querySelector(".dock-icon")).style.transform).toBe("");
  });
  it("starts at once when the finger slides along the bar, and opens More at its end", () => {
    point("pointerdown", 40);
    point("pointermove", 90);
    point("pointermove", 390);
    point("pointerup", 390);
    expect(onMore).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });
  it("opens nothing when the finger lets go well above the bar, or the phone takes the finger away", () => {
    point("pointerdown", 40);
    point("pointermove", 200);
    point("pointermove", 200, 400);
    point("pointerup", 200, 400);
    point("pointerdown", 40);
    point("pointermove", 200);
    point("pointercancel", 200);
    point("pointerup", 200);
    expect(onOpen).not.toHaveBeenCalled();
    expect(onMore).not.toHaveBeenCalled();
  });
});
