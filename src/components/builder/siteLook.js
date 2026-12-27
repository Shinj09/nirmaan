import { ensureContrast, readableOn } from "../../utils/color.js";
import { LAYOUT_DEFAULTS } from "../../templates/siteLayout.js";

// Shared by every website section, so all buttons and images follow the same rules.

const RADIUS = { pill: "rounded-full", rounded: "rounded-xl", square: "rounded-none" };

export function radiusOf(theme) {
  return RADIUS[theme.buttonStyle] || RADIUS.pill;
}

// How the site's buttons look: shape and colour come from the theme, text colour is picked for contrast.
export function buttonLook(theme) {
  const bg = theme.buttonColor === "primary" ? theme.primaryColor : theme.accentColor;
  return {
    className: radiusOf(theme) + " font-semibold shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl",
    style: { backgroundColor: bg, color: readableOn(bg) },
  };
}

// The colour of headings, prices and links: the main colour, or the bright highlight colour on a dark website.
export const ink = (theme) => theme.headingColor || theme.primaryColor;

/** The theme with the colours worked out for its background. */
export function siteTheme(theme) {
  if (theme.surface !== "dark") return theme;
  return {
    ...theme,
    // A nearly black main colour would vanish on a dark page (picked buttons, the cart bar): make it a little lighter.
    primaryColor: ensureContrast(theme.primaryColor, "#1f1f26", 1.8),
    headingColor: ensureContrast(theme.accentColor, "#2e2e38", 4.5),
    onPrimary: "#ffffff",
  };
}

const mix = (color, percent, base) => "color-mix(in oklab, " + color + " " + percent + "%, " + base + ")";

// On a dark website the greys swap places: light backgrounds become dark and dark text becomes light.
// The app's greys all read these numbers (src/styles/index.css).
const DARK_GREYS = {
  "--brand-c": "0.1", // dark text turns into light text without the app's own colour in it
  "--l-slate-50": "0.21", "--l-slate-100": "0.25", "--l-slate-200": "0.34", "--l-slate-300": "0.42", "--l-slate-400": "0.62",
  "--l-slate-500": "0.72", "--l-slate-600": "0.78", "--l-slate-700": "0.84", "--l-slate-800": "0.9", "--l-slate-900": "0.95",
};

/** The style of the website's outer box: page colours that the rules in index.css (.site) use. */
export function siteVars(theme) {
  const p = theme.primaryColor;
  if (theme.surface === "dark") {
    return {
      ...DARK_GREYS,
      "--color-slate-200": "oklch(0.36 0.015 var(--neutral-h))",
      "--site-bg": mix(p, 12, "#0e0e11"),
      "--site-alt": mix(p, 16, "#15151a"),
      "--site-card": mix(p, 18, "#1f1f26"),
      colorScheme: "dark",
    };
  }
  if (theme.surface === "tint") return { "--site-bg": mix(p, 4, "#ffffff"), "--site-alt": mix(p, 9, "#ffffff"), "--site-card": "#ffffff" };
  return { "--site-bg": "#ffffff", "--site-alt": "var(--color-slate-50)", "--site-card": "#ffffff" };
}

/** The design choices as data attributes, for the rules in index.css (.site). */
export function siteData(theme) {
  const v = (key) => theme[key] || LAYOUT_DEFAULTS[key];
  return {
    "data-surface": v("surface"), "data-card": v("cardStyle"), "data-corners": v("corners"), "data-spacing": v("spacing"),
    "data-heading": v("headingStyle"), "data-align": v("headingAlign"), "data-products": v("productStyle"),
  };
}

// Only images stored in our own Supabase Storage are ever drawn.
const STORAGE_PREFIX = (import.meta.env.VITE_SUPABASE_URL || "") + "/storage/v1/object/public/";
export function safeImage(url) {
  return typeof url === "string" && url.startsWith(STORAGE_PREFIX) ? url : "";
}

// Keep only digits (and a leading +) so phone links cannot carry anything unexpected.
export const digits = (s) => (s || "").replace(/[^0-9+]/g, "");

export const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export const PHONE_RE = /^[0-9+ -]{7,20}$/;

/** A price as visitors see it. */
export function formatPrice(p) {
  return "Rs. " + Number(p).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
