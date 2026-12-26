// Ready-made looks for a business website. Choosing one sets colours, font and button shape;
// the owner can still change any of them afterwards. primaryColor is always dark enough for
// white text (checked by siteThemes.test.js). `layout` holds the design choices of siteLayout.js that differ
// from the plain ones, so two looks differ in shape and not only in colour.
import { LAYOUT_DEFAULTS } from "./siteLayout.js";

export const SITE_THEMES = [
  { id: "himalayan", name: "Himalayan", for: "Restaurants, cafés", primaryColor: "#0f3b37", accentColor: "#dcae4a", fontStyle: "classic", buttonStyle: "pill", layout: { heroStyle: "framed", surface: "tint", headingStyle: "serif" } },
  { id: "bazaar", name: "Bazaar", for: "Shops, electronics, online stores", primaryColor: "#7c2d12", accentColor: "#f97316", fontStyle: "modern", buttonStyle: "rounded", layout: { heroStyle: "left", headerStyle: "solid", cardStyle: "outline", corners: "soft", spacing: "compact", headingStyle: "heavy", headingAlign: "left", productStyle: "compact" } },
  { id: "blush", name: "Blush beauty", for: "Cosmetics, salons, fashion", primaryColor: "#6b1d3a", accentColor: "#f4a7b9", fontStyle: "classic", buttonStyle: "pill", layout: { heroStyle: "split", headerStyle: "centered", surface: "tint", headingStyle: "serif", spacing: "airy", productStyle: "photo" } },
  { id: "fresh", name: "Fresh market", for: "Groceries, bakeries, organic", primaryColor: "#14532d", accentColor: "#a3e635", fontStyle: "friendly", buttonStyle: "pill", layout: { heroStyle: "split", cardStyle: "lifted", productStyle: "compact" } },
  { id: "ocean", name: "Ocean", for: "Travel, hotels, services", primaryColor: "#0c4a6e", accentColor: "#38bdf8", fontStyle: "modern", buttonStyle: "rounded", layout: { heroStyle: "left", corners: "soft", spacing: "airy", headingAlign: "left" } },
  { id: "midnight", name: "Midnight luxe", for: "Jewellery, premium brands", primaryColor: "#111827", accentColor: "#d4af37", fontStyle: "classic", buttonStyle: "square", layout: { headerStyle: "centered", surface: "dark", cardStyle: "outline", corners: "sharp", spacing: "airy", headingStyle: "serif", productStyle: "photo" } },
  { id: "playful", name: "Playful", for: "Toys, kids, sweets", primaryColor: "#4c1d95", accentColor: "#facc15", fontStyle: "friendly", buttonStyle: "pill", layout: { heroStyle: "framed", surface: "tint", cardStyle: "lifted", headingStyle: "heavy" } },
  { id: "mono", name: "Minimal", for: "Studios, clothing, anything modern", primaryColor: "#18181b", accentColor: "#e4e4e7", fontStyle: "modern", buttonStyle: "square", layout: { heroStyle: "minimal", cardStyle: "flat", corners: "sharp", spacing: "airy", headingStyle: "caps", headingAlign: "left", productStyle: "photo" } },
];

export const BUTTON_STYLES = [
  { id: "pill", name: "Pill" },
  { id: "rounded", name: "Rounded" },
  { id: "square", name: "Square" },
];

/** The theme fields a preset sets, ready to merge into site.theme. */
export function themeFromPreset(id) {
  const t = SITE_THEMES.find((x) => x.id === id);
  if (!t) return null;
  return {
    preset: t.id,
    primaryColor: t.primaryColor,
    accentColor: t.accentColor,
    fontStyle: t.fontStyle,
    buttonStyle: t.buttonStyle,
    ...LAYOUT_DEFAULTS,
    ...t.layout,
  };
}
