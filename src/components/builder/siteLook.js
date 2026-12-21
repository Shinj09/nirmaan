import { readableOn } from "../../utils/color.js";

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

// Only images stored in our own Supabase Storage are ever drawn.
const STORAGE_PREFIX = (import.meta.env.VITE_SUPABASE_URL || "") + "/storage/v1/object/public/";
export function safeImage(url) {
  return typeof url === "string" && url.startsWith(STORAGE_PREFIX) ? url : "";
}

// Keep only digits (and a leading +) so phone links cannot carry anything unexpected.
export const digits = (s) => (s || "").replace(/[^0-9+]/g, "");

export const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export const PHONE_RE = /^[0-9+ -]{7,20}$/;
