import { act, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AiMonkey from "./AiMonkey.jsx";

afterEach(() => vi.useRealTimers());

it("holds nothing while idle or watching", () => {
  const { container, rerender } = render(<AiMonkey />);
  const svg = container.querySelector("svg");
  expect(svg.dataset.mood).toBe("idle");
  rerender(<AiMonkey mood="typing" look={5} />);
  expect(svg.dataset.prop).toBe("none");
  expect(svg.style.getPropertyValue("--look")).toBe("3.5px");
});

it("reads a book, then uses the computer, while thinking", () => {
  vi.useFakeTimers();
  const { container, rerender } = render(<AiMonkey mood="thinking" />);
  const svg = container.querySelector("svg");
  expect(svg.dataset.prop).toBe("book");
  act(() => vi.advanceTimersByTime(5000));
  expect(svg.dataset.prop).toBe("computer");
  rerender(<AiMonkey mood="idle" />);
  expect(svg.dataset.prop).toBe("none");
});

it("is a decoration for screen readers", () => {
  const { container } = render(<AiMonkey />);
  expect(container.querySelector("svg").getAttribute("aria-hidden")).toBe("true");
});
