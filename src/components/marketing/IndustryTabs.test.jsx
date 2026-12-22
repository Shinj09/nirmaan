import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import IndustryTabs from "./IndustryTabs.jsx";

const INDUSTRIES = [
  { id: "a", label: "Tab A", title: "Title A", text: "Text A", points: ["Point A"], mock: <p>Mock A</p> },
  { id: "b", label: "Tab B", title: "Title B", text: "Text B", points: ["Point B"], mock: <p>Mock B</p> },
  { id: "c", label: "Tab C", title: "Title C", text: "Text C", points: ["Point C"], mock: <p>Mock C</p> },
];

function setup() {
  render(<IndustryTabs industries={INDUSTRIES} />);
  return screen.getAllByRole("tab");
}

const visiblePanel = () => screen.getByRole("tabpanel");

describe("IndustryTabs", () => {
  it("starts on the first tab, and only that tab is in the Tab order", () => {
    const tabs = setup();
    expect(screen.getByRole("tablist", { name: "Type of business" })).toBeInTheDocument();
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    expect(visiblePanel()).toHaveTextContent("Title A");
    expect(screen.queryByRole("tabpanel", { name: "Tab B" })).toBeNull();
  });

  it("links every tab to a real panel", () => {
    const tabs = setup();
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      expect(panel).not.toBeNull();
      expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
    }
  });

  it("shows the panel of the tab that is clicked", () => {
    const tabs = setup();
    fireEvent.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("aria-selected", "false");
    expect(visiblePanel()).toHaveTextContent("Point B");
    expect(visiblePanel()).toHaveTextContent("Mock B");
    expect(visiblePanel()).toHaveTextContent("Sample data shown.");
  });

  it("moves with the arrow keys, Home and End, and wraps around", () => {
    const tabs = setup();
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(tabs[1]);

    fireEvent.keyDown(tabs[1], { key: "End" });
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tabs[2], { key: "ArrowRight" });
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tabs[0], { key: "ArrowLeft" });
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tabs[2], { key: "Home" });
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(tabs[0]);
  });

  it("ignores other keys", () => {
    const tabs = setup();
    fireEvent.keyDown(tabs[0], { key: "Enter" });
    fireEvent.keyDown(tabs[0], { key: "a" });
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
  });
});
