import { Suspense, lazy } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import worker from "../../worker/index.js";
import wrangler from "../../wrangler.jsonc?raw";
import PageGuard from "../components/common/PageGuard.jsx";
import { ignoreFailure, repairFiles, watchForUpdates } from "./freshCode.js";

const answer = (/** @type {string} */ type) => ({ ok: true, headers: new Headers({ "Content-Type": type }) });
beforeEach(() => sessionStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("answers 'not found' for a removed file and lets nobody keep that answer", async () => {
  const env = { ASSETS: { fetch: vi.fn(async () => new Response("app")) } };
  const gone = await worker.fetch(new Request("https://x.test/assets/Fees-old.js"), env);
  expect([gone.status, gone.headers.get("Cache-Control")]).toEqual([404, "no-store"]);
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  expect(await (await worker.fetch(new Request("https://x.test/s/shop"), env)).text()).toBe("app");
  expect(wrangler).toContain('"main": "./worker/index.js"');
});

it("asks again only for files the browser kept as a web page", async () => {
  const fetched = vi.fn(async (/** @type {string} */ url) => answer(url.includes("bad") ? "text/html" : "text/javascript"));
  vi.stubGlobal("fetch", fetched);
  const at = window.location.origin + "/assets/";
  await repairFiles(`Failed to fetch dynamically imported module: ${at}bad-1.js and ${at}good-1.js https://other.test/assets/bad.js`);
  expect(fetched.mock.calls.filter((c) => /** @type {any} */ (c)[1].cache === "reload").map((c) => c[0])).toEqual([at + "bad-1.js"]);
  expect(fetched.mock.calls.some((c) => c[0].includes("other.test"))).toBe(false);
});

it("does not reload for a page that was only downloaded ahead of time", async () => {
  watchForUpdates();
  const fail = async (/** @type {boolean} */ quiet) => {
    const event = /** @type {any} */ (new Event("vite:preloadError"));
    event.payload = new Error("gone");
    window.dispatchEvent(event);
    if (quiet) ignoreFailure(event.payload);
    await new Promise((r) => setTimeout(r, 5));
  };
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  await fail(true);
  expect(sessionStorage.getItem("nirmaan.reloaded")).toBeNull();
  await fail(false);
  expect(sessionStorage.getItem("nirmaan.reloaded")).not.toBeNull();
});

it("keeps the rest of the app on screen when one page cannot be downloaded", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const Broken = lazy(() => Promise.reject(new Error("gone")));
  render(<><button>Menu</button><PageGuard><Suspense fallback="..."><Broken /></Suspense></PageGuard></>);
  expect(await screen.findByRole("button", { name: "Load it again" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Menu" })).toBeTruthy();
});
