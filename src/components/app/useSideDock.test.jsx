import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { useSideDock } from "./useSideDock.js";

const NAMES = ["Overview", "Orders", "Payments", "Settings"];
function Bar({ on = true }) {
  const bar = useRef(/** @type {HTMLDivElement | null} */ (null));
  const tip = useRef(/** @type {HTMLSpanElement | null} */ (null));
  useSideDock(bar, tip, on);
  return (
    <div ref={bar} data-testid="bar">
      {NAMES.map((n) => <a key={n} href="/" data-dock-name={n}><span className="side-icon" data-testid={n} /></a>)}
      <span ref={tip} data-testid="tip" />
    </div>
  );
}
const grown = () => NAMES.filter((n) => screen.getByTestId(n).style.transform);
const mouse = (/** @type {number} */ clientY, pointerType = "mouse") => {
  const e = new MouseEvent("pointermove", { bubbles: true, clientY });
  Object.defineProperty(e, "pointerType", { value: pointerType });
  fireEvent(screen.getByTestId("bar"), e);
};

beforeEach(() => {
  // Rows of 46 px under each other, as on the real page.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
    const i = NAMES.indexOf(/** @type {HTMLElement} */ (this).dataset.dockName ?? "");
    return /** @type {DOMRect} */ ({ top: Math.max(0, i) * 46, height: 46 });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("lifts the icon under the mouse most, names it, and puts everything back", () => {
  render(<Bar />);
  mouse(46 + 23);
  expect(screen.getByTestId("Orders").style.transform).toContain("scale(1.5)");
  expect(grown()).toEqual(["Overview", "Orders", "Payments"]);
  expect(screen.getByTestId("tip").textContent).toBe("Orders");
  expect(screen.getByTestId("tip").style.opacity).toBe("1");
  fireEvent(screen.getByTestId("bar"), new MouseEvent("pointerleave"));
  expect(grown()).toEqual([]);
  expect(screen.getByTestId("tip").style.opacity).toBe("0");
});

it("does nothing for a finger, or when the sidebar shows names", () => {
  const { rerender } = render(<Bar />);
  mouse(69, "touch");
  expect(grown()).toEqual([]);
  mouse(69);
  rerender(<Bar on={false} />);
  expect(grown()).toEqual([]);
  mouse(69);
  expect(grown()).toEqual([]);
});
