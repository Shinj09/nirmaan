import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createShown } from "./shown.js";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it("asks the server for nothing while the page waits", () => {
  const read = vi.fn();
  createShown(false).whileShown(read, 1000);
  vi.advanceTimersByTime(60000);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(read).not.toHaveBeenCalled();
});

it("reads on arrival, goes on while the page is open, and stops when it is left", () => {
  const read = vi.fn();
  const shown = createShown(false);
  const stop = shown.whileShown(read, 10000);
  vi.advanceTimersByTime(8000);
  shown.set(true);
  expect(read).not.toHaveBeenCalled(); // not during the slide
  vi.advanceTimersByTime(500);
  expect(read).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(20000);
  expect(read).toHaveBeenCalledTimes(3);
  shown.set(false);
  vi.advanceTimersByTime(60000);
  expect(read).toHaveBeenCalledTimes(3);
  shown.set(true);
  stop();
  vi.advanceTimersByTime(60000);
  expect(read).toHaveBeenCalledTimes(3);
});

it("does not read twice when it was read a moment ago", () => {
  const read = vi.fn();
  const shown = createShown(false);
  shown.whileShown(read);
  shown.set(true);
  vi.advanceTimersByTime(5000);
  expect(read).not.toHaveBeenCalled();
});
