import { describe, it, expect } from "vitest";
import { applyAppearance, cleanAppearance, DEFAULT_APPEARANCE, loadAppearance, resolveMode, sameAppearance, saveAppearance, STORAGE_KEY } from "../../src/lib/appearance.js";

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
    saveAppearance({ theme: "rose", glass: true, mode: "dark", density: "compact" }, s);
    expect(loadAppearance(s)).toEqual({ ...DEFAULT_APPEARANCE, theme: "rose", glass: true, mode: "dark", density: "compact" });
  });

  it("starts new people on Saffron & Graphite and keeps older saved choices", () => {
    expect(DEFAULT_APPEARANCE.theme).toBe("studio");
    // Settings saved before the Customise panel had only theme, glass and mode.
    expect(cleanAppearance({ theme: "himalaya", glass: true, mode: "dark" })).toEqual({
      ...DEFAULT_APPEARANCE, theme: "himalaya", glass: true, mode: "dark",
    });
    expect(cleanAppearance({ text: "huge", sidebar: "icons", motion: "reduced" })).toMatchObject({ text: "normal", sidebar: "icons", motion: "reduced" });
    expect(cleanAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(sameAppearance({ theme: "studio" }, DEFAULT_APPEARANCE)).toBe(true);
    expect(sameAppearance({ theme: "rose" }, DEFAULT_APPEARANCE)).toBe(false);
  });

  it("puts the settings on the page; Forest & Marigold is the stylesheet's base", () => {
    const root = document.createElement("html");
    applyAppearance({ ...DEFAULT_APPEARANCE, theme: "ocean", text: "large" }, root);
    expect(root.dataset.theme).toBe("ocean");
    expect(root.dataset.glass).toBe("off");
    expect(root.dataset.text).toBe("large");
    applyAppearance({ ...DEFAULT_APPEARANCE, theme: "himalaya", glass: true }, root);
    expect(root.dataset.theme).toBeUndefined();
    expect(root.dataset.glass).toBe("on");
    applyAppearance(DEFAULT_APPEARANCE, root);
    expect(root.dataset.theme).toBe("studio");
    expect(root.dataset.density).toBe("comfortable");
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
