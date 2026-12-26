import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Install from "./Install.jsx";
import { chromeLink, deviceKind } from "../lib/install.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

const win = /** @type {any} */ (window);
const open = (ua) => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
  return render(<MemoryRouter><Install /></MemoryRouter>);
};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete win.installOffer;
});

describe("deviceKind", () => {
  it("tells phones, iPads and computers apart", () => {
    expect(deviceKind(IPHONE)).toEqual({ system: "ios", inapp: false });
    expect(deviceKind(ANDROID)).toEqual({ system: "android", inapp: false });
    expect(deviceKind(MAC, 0).system).toBe("computer");
    expect(deviceKind(MAC, 5).system).toBe("ios");
  });
  it("notices the browser inside another app", () => {
    expect(deviceKind(IPHONE + " [FBAN/FBIOS;FBAV/480.0]").inapp).toBe(true);
    expect(deviceKind(ANDROID.replace("Pixel 8)", "Pixel 8; wv)")).inapp).toBe(true);
  });
});

describe("the install page", () => {
  it("shows the iPhone steps, with no button that cannot work", () => {
    open(IPHONE);
    expect(screen.getByText("Add to Home Screen")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /install/i })).toBeNull();
  });

  it("opens Android's install window when the offer arrives", async () => {
    open(ANDROID);
    expect(screen.queryByRole("button", { name: /install nirmaan/i })).toBeNull();
    const prompt = vi.fn().mockResolvedValue({ outcome: "accepted" });
    act(() => {
      win.installOffer = { prompt };
      window.dispatchEvent(new Event("installoffer"));
    });
    fireEvent.click(screen.getByRole("button", { name: /install nirmaan/i }));
    expect(await screen.findByRole("status")).toHaveTextContent("Installing");
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it("falls back to the menu steps after the person says no", async () => {
    win.installOffer = { prompt: vi.fn().mockResolvedValue({ outcome: "dismissed" }) };
    open(ANDROID);
    fireEvent.click(screen.getByRole("button", { name: /install nirmaan/i }));
    expect(await screen.findByText("Install app")).toBeInTheDocument();
  });

  it("sends people out of the browser inside another app", () => {
    open(ANDROID + " [FB_IAB/FB4A;FBAV/480.0]");
    expect(screen.getByRole("link", { name: /open in chrome/i })).toHaveAttribute("href", chromeLink(window.location.origin + "/install"));
  });
});
