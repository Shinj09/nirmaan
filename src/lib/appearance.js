// How the NIRMAAN dashboard looks for one person (the Customise panel): colour style, light or dark,
// glass, density, text size, motion and sidebar. Saved on this device (localStorage) and, when
// logged in, in the person's account so it follows them to other devices. Nothing here is private
// and nothing here is used for security. The numbers behind each
// theme live in src/styles/index.css. index.html repeats applyAppearance() in a few lines so the
// right colours show before the app has loaded (no flash of the default theme).

export const STORAGE_KEY = "nirmaan.appearance";

// swatch: [main colour, highlight colour], only used to draw the picker.
// Ids are kept from earlier versions so saved choices still work; only the names changed.
export const APP_THEMES = [
  { id: "studio", name: "Saffron & Graphite", hint: "Charcoal with saffron highlights", swatch: ["#25282e", "#ee8a2a"] },
  { id: "himalaya", name: "Forest & Marigold", hint: "Forest green and gold", swatch: ["#0f3b37", "#c9962b"] },
  { id: "indigo", name: "Indigo Night", hint: "Deep indigo and electric blue", swatch: ["#221d5c", "#4f8df5"] },
  { id: "ocean", name: "Ocean", hint: "Deep blue and sky", swatch: ["#1b2f5c", "#3f9fd6"] },
  { id: "aurora", name: "Violet", hint: "Violet and magenta", swatch: ["#35195e", "#d870c9"] },
  { id: "rose", name: "Rose", hint: "Berry and blush, for beauty shops", swatch: ["#4f1830", "#e38a86"] },
  { id: "saffron", name: "Terracotta", hint: "Warm brown and saffron", swatch: ["#4a2410", "#e3922a"] },
  { id: "graphite", name: "Graphite & Green", hint: "Minimal charcoal and green", swatch: ["#262b33", "#5bb57a"] },
];

// Each option: the allowed values, first one is the default.
export const OPTIONS = {
  density: ["comfortable", "compact"],
  text: ["normal", "large"],
  motion: ["normal", "reduced"],
  sidebar: ["full", "icons"],
};

/**
 * @typedef {{ theme: string, glass: boolean, mode: string, density: string, text: string, motion: string, sidebar: string }} Appearance
 */

/** @type {Appearance} */
export const DEFAULT_APPEARANCE = {
  theme: "studio",
  glass: false,
  mode: "light",
  density: "comfortable",
  text: "normal",
  motion: "normal",
  sidebar: "full",
};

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

/**
 * Checks settings from any source (this device, the account, an old version) and fills gaps
 * with the default, so a broken or outdated value can never break the page.
 */
/** @returns {Appearance} */
export function cleanAppearance(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  /** @type {Appearance} */
  const out = {
    ...DEFAULT_APPEARANCE,
    theme: THEME_IDS.has(r.theme) ? r.theme : DEFAULT_APPEARANCE.theme,
    glass: typeof r.glass === "boolean" ? r.glass : DEFAULT_APPEARANCE.glass,
    mode: MODE_IDS.has(r.mode) ? r.mode : DEFAULT_APPEARANCE.mode,
  };
  for (const [key, allowed] of Object.entries(OPTIONS)) out[key] = allowed.includes(r[key]) ? r[key] : allowed[0];
  return out;
}

/** Read saved settings; anything missing or broken falls back to the default. */
export function loadAppearance(storage = globalThis.localStorage) {
  try {
    return cleanAppearance(JSON.parse(storage?.getItem(STORAGE_KEY) ?? "{}"));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

/** True when two settings objects would look the same. */
export function sameAppearance(a, b) {
  const x = cleanAppearance(a);
  const y = cleanAppearance(b);
  return Object.keys(x).every((k) => x[k] === y[k]);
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
  // Forest & Marigold is the stylesheet's base, so it needs no attribute.
  if (appearance.theme === "himalaya") delete root.dataset.theme;
  else root.dataset.theme = appearance.theme;
  root.dataset.glass = appearance.glass ? "on" : "off";
  root.dataset.mode = resolveMode(appearance.mode);
  for (const key of Object.keys(OPTIONS)) root.dataset[key] = appearance[key] ?? OPTIONS[key][0];
  const theme = APP_THEMES.find((t) => t.id === appearance.theme) || APP_THEMES[0];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.swatch[0]);
}
