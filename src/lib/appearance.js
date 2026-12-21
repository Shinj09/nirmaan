// The owner's look-and-feel for the NIRMAAN dashboard: a colour theme and glass on/off.
// Saved on this device only (localStorage); nothing here is private. The numbers behind each
// theme live in src/styles/index.css. index.html repeats applyAppearance() in a few lines so the
// right colours show before the app has loaded (no flash of the default theme).

export const STORAGE_KEY = "nirmaan.appearance";

// swatch: [main colour, highlight colour], only used to draw the picker.
export const APP_THEMES = [
  { id: "himalaya", name: "Himalaya", hint: "Forest green and gold", swatch: ["#0f3b37", "#c9962b"] },
  { id: "ocean", name: "Ocean", hint: "Deep blue and sky", swatch: ["#1b2f5c", "#3f9fd6"] },
  { id: "rose", name: "Rose", hint: "Berry and blush, for beauty shops", swatch: ["#4f1830", "#e38a86"] },
  { id: "saffron", name: "Saffron", hint: "Warm brown and saffron", swatch: ["#4a2410", "#e3922a"] },
  { id: "aurora", name: "Aurora", hint: "Violet and magenta", swatch: ["#35195e", "#d870c9"] },
  { id: "graphite", name: "Graphite", hint: "Minimal charcoal and green", swatch: ["#262b33", "#5bb57a"] },
];

export const DEFAULT_APPEARANCE = { theme: "himalaya", glass: true, mode: "light" };

// Light or dark dashboard. "auto" follows the phone or computer's own setting.
export const MODES = [
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
  { id: "auto", name: "Auto" },
];
const MODE_IDS = new Set(MODES.map((m) => m.id));

/** "light" or "dark", after working out "auto". */
export function resolveMode(mode, prefersDark = globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false) {
  if (mode === "dark") return "dark";
  if (mode === "auto") return prefersDark ? "dark" : "light";
  return "light";
}

const THEME_IDS = new Set(APP_THEMES.map((t) => t.id));

/** Read saved settings; anything missing or broken falls back to the default. */
export function loadAppearance(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "{}") || {};
    return {
      theme: THEME_IDS.has(raw.theme) ? raw.theme : DEFAULT_APPEARANCE.theme,
      glass: typeof raw.glass === "boolean" ? raw.glass : DEFAULT_APPEARANCE.glass,
      mode: MODE_IDS.has(raw.mode) ? raw.mode : DEFAULT_APPEARANCE.mode,
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveAppearance(appearance, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Private browsing: it still works, it just is not remembered.
  }
}

/** Put the settings on <html>, where the stylesheet reads them. */
export function applyAppearance(appearance, root = document.documentElement) {
  if (appearance.theme === DEFAULT_APPEARANCE.theme) delete root.dataset.theme;
  else root.dataset.theme = appearance.theme;
  root.dataset.glass = appearance.glass ? "on" : "off";
  root.dataset.mode = resolveMode(appearance.mode);
  const theme = APP_THEMES.find((t) => t.id === appearance.theme) || APP_THEMES[0];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.swatch[0]);
}
