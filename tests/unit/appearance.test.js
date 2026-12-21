import { describe, it, expect } from "vitest";
import { applyAppearance, DEFAULT_APPEARANCE, loadAppearance, resolveMode, saveAppearance, STORAGE_KEY } from "../../src/lib/appearance.js";

/** @returns {any} */
const fakeStorage = (value) => {
  const store = { [STORAGE_KEY]: value };
  return { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), store };
};

describe("dashboard appearance", () => {
  it("falls back to the default when nothing or something broken is saved", () => {
    expect(loadAppearance(fakeStorage(undefined))).toEqual(DEFAULT_APPEARANCE);
    expect(loadAppearance(fakeStorage("{not json"))).toEqual(DEFAULT_APPEARANCE);
    expect(loadAppearance(fakeStorage(JSON.stringify({ theme: "<script>", glass: "yes" })))).toEqual(DEFAULT_APPEARANCE);
  });

  it("saves and loads a choice", () => {
    const s = fakeStorage(undefined);
    saveAppearance({ theme: "rose", glass: false, mode: "dark" }, s);
    expect(loadAppearance(s)).toEqual({ theme: "rose", glass: false, mode: "dark" });
  });

  it("puts the theme on the page, and removes it for the default", () => {
    const root = document.createElement("html");
    applyAppearance({ theme: "ocean", glass: false }, root);
    expect(root.dataset.theme).toBe("ocean");
    expect(root.dataset.glass).toBe("off");
    applyAppearance(DEFAULT_APPEARANCE, root);
    expect(root.dataset.theme).toBeUndefined();
    expect(root.dataset.glass).toBe("on");
    expect(root.dataset.mode).toBe("light");
  });

  it("works out light, dark and auto", () => {
    expect(resolveMode("dark", false)).toBe("dark");
    expect(resolveMode("light", true)).toBe("light");
    expect(resolveMode("auto", true)).toBe("dark");
    expect(resolveMode("auto", false)).toBe("light");
    expect(resolveMode("<script>", true)).toBe("light");
    expect(loadAppearance(fakeStorage(JSON.stringify({ mode: "sepia" }))).mode).toBe("light");
  });
});
