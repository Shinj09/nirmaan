import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

let tell = () => {};
const loadAgain = vi.fn();
vi.mock("../../lib/newVersion.js", () => ({ watchVersion: (/** @type {() => void} */ fn) => { tell = fn; return () => {}; } }));
vi.mock("../../lib/freshCode.js", () => ({ loadAgain: () => loadAgain() }));
const { default: AppPrompts } = await import("./AppPrompts.jsx");

const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
const device = (/** @type {string} */ ua) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
const show = (path = "/") => render(<MemoryRouter initialEntries={[path]}><AppPrompts /></MemoryRouter>);

beforeEach(() => { localStorage.clear(); /** @type {any} */ (window).installOffer = null; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); loadAgain.mockClear(); });

it("offers the app on a phone, and not again after Not now", () => {
  device(ANDROID);
  show();
  expect(screen.getByRole("link", { name: "Install" }).getAttribute("href")).toBe("/install");
  fireEvent.click(screen.getByText("Not now"));
  expect(screen.queryByText("Install NIRMAAN")).toBeNull();
  cleanup();
  show();
  expect(screen.queryByText("Install NIRMAAN")).toBeNull();
});

it("opens the phone's own install window when the browser allows it", async () => {
  device(ANDROID);
  const prompt = vi.fn(async () => ({ outcome: "accepted" }));
  /** @type {any} */ (window).installOffer = { prompt };
  show("/dashboard");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Install" })));
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Install NIRMAAN")).toBeNull();
});

it("stays away on a computer and over forms", () => {
  show();
  expect(screen.queryByText("Install NIRMAAN")).toBeNull();
  cleanup();
  device(ANDROID);
  show("/register");
  expect(screen.queryByText("Install NIRMAAN")).toBeNull();
});

it("brings the update back an hour after Later", () => {
  vi.useFakeTimers();
  show("/orders");
  act(() => tell());
  fireEvent.click(screen.getByRole("button", { name: "Later" }));
  expect(screen.queryByText("A new version is ready")).toBeNull();
  act(() => vi.advanceTimersByTime(60 * 60000));
  expect(screen.queryByText("A new version is ready")).not.toBeNull();
  vi.useRealTimers();
});

it("shows an update button, which loads the new version only when it is pressed", () => {
  show("/orders");
  expect(screen.queryByText("A new version is ready")).toBeNull();
  act(() => tell());
  expect(loadAgain).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  expect(loadAgain).toHaveBeenCalledTimes(1);
});
