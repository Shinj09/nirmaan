import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

let asApp = true;
let status = "off";
const turnOnAlerts = vi.fn(async () => { status = "on"; return { ok: true }; });
vi.mock("../../lib/install.js", () => ({ openedAsApp: () => asApp }));
vi.mock("../../lib/pushAlerts.js", () => ({ alertStatus: async () => status, turnOnAlerts: () => turnOnAlerts() }));
const { default: PhoneSetup } = await import("./PhoneSetup.jsx");

const getCurrentPosition = vi.fn((/** @type {() => void} */ ok) => ok());
beforeEach(() => {
  localStorage.clear();
  asApp = true;
  status = "off";
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("asks only after a tap, and only once", async () => {
  render(<PhoneSetup businessId="shop" canSetPlace />);
  fireEvent.click(await screen.findByLabelText("Allow alerts"));
  await waitFor(() => expect(turnOnAlerts).toHaveBeenCalledTimes(1));
  expect(getCurrentPosition).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Allow location"));
  expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getAllByText("On")).toHaveLength(2));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  cleanup();
  status = "off";
  render(<PhoneSetup businessId="shop" canSetPlace />);
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByText("Set up this phone")).toBeNull();
});

it("does not ask staff for a location they cannot use", async () => {
  render(<PhoneSetup businessId="shop" canSetPlace={false} />);
  await screen.findByLabelText("Allow alerts");
  expect(screen.queryByLabelText("Allow location")).toBeNull();
});

it("says nothing in a browser tab, or when everything is allowed already", async () => {
  asApp = false;
  render(<PhoneSetup businessId="shop" canSetPlace />);
  asApp = true;
  status = "on";
  render(<PhoneSetup businessId="shop" canSetPlace={false} />);
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByText("Set up this phone")).toBeNull();
});
