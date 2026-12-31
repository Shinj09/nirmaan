import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Tabs from "./Tabs.jsx";

vi.mock("../../contexts/AppearanceContext.jsx", () => ({ useAppearance: () => ({ appearance: { motion: "full" } }) }));
afterEach(cleanup);

const items = /** @type {[string, string][]} */ ([["a", "Active"], ["w", "Waiting"], ["d", "Done"]]);

it("marks the chosen tab and reports a new choice", () => {
  const onChange = vi.fn();
  const { rerender } = render(<Tabs label="Show" items={items} value="a" onChange={onChange} />);
  expect(screen.getByRole("tab", { name: "Active" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("tab", { name: "Done" }));
  expect(onChange).toHaveBeenCalledWith("d");
  rerender(<Tabs label="Show" items={items} value="d" onChange={onChange} />);
  expect(screen.getAllByRole("tab", { selected: true }).map((t) => t.textContent)).toEqual(["Done"]);
  expect(document.querySelectorAll("[data-mark]")).toHaveLength(1);
});

it("moves between tabs with the arrow keys, round the ends too", () => {
  render(<Tabs label="Show" items={items} value="a" onChange={() => {}} />);
  const [first, , last] = screen.getAllByRole("tab");
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(last);
  fireEvent.keyDown(last, { key: "ArrowRight" });
  expect(document.activeElement).toBe(first);
});
