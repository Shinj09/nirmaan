import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mainFiles, updateIsReady, watchVersion } from "./newVersion.js";

const page = (/** @type {string} */ name) => `<html><head><link rel="stylesheet" href="/assets/${name}.css"><script type="module" src="/assets/${name}.js"></script><script src="/other.js"></script></head></html>`;
const online = (/** @type {string} */ html, ok = true) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, text: async () => html })));

beforeEach(() => {
  document.head.innerHTML = '<link rel="stylesheet" href="/assets/one.css"><link rel="stylesheet" href="/assets/later.css">';
  const script = document.createElement("script");
  script.type = "module";
  script.setAttribute("src", "/assets/one.js");
  document.head.append(script);
});
afterEach(() => {
  document.head.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("finds only the main files", () => {
  expect(mainFiles(page("one")).sort()).toEqual(["/assets/one.css", "/assets/one.js"]);
});

it("knows the same version from a new one", async () => {
  online(page("one"));
  expect(await updateIsReady()).toBe(false);
  online(page("two"));
  expect(await updateIsReady()).toBe(true);
});

it("never offers an update it is not sure of", async () => {
  online("<p>Something else</p>");
  expect(await updateIsReady()).toBe(false);
  online(page("two"), false);
  expect(await updateIsReady()).toBe(false);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  expect(await updateIsReady()).toBe(false);
});

it("looks again later, tells once, and then stops asking", async () => {
  vi.useFakeTimers();
  online(page("one"));
  const ready = vi.fn();
  const stop = watchVersion(ready, 120000);
  await vi.advanceTimersByTimeAsync(1000);
  expect(ready).not.toHaveBeenCalled();
  online(page("two"));
  await vi.advanceTimersByTimeAsync(120000);
  expect(ready).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(600000);
  expect(ready).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  stop();
});
