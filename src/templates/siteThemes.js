// Ready-made looks for a business website. Choosing one sets colours, font and button shape;
// the owner can still change any of them afterwards. primaryColor is always dark enough for
// white text (checked by siteThemes.test.js).

export const SITE_THEMES = [
  { id: "himalayan", name: "Himalayan", for: "Restaurants, cafés", primaryColor: "#0f3b37", accentColor: "#dcae4a", fontStyle: "classic", buttonStyle: "pill" },
  { id: "bazaar", name: "Bazaar", for: "Shops, electronics, online stores", primaryColor: "#7c2d12", accentColor: "#f97316", fontStyle: "modern", buttonStyle: "rounded" },
  { id: "blush", name: "Blush beauty", for: "Cosmetics, salons, fashion", primaryColor: "#6b1d3a", accentColor: "#f4a7b9", fontStyle: "classic", buttonStyle: "pill" },
  { id: "fresh", name: "Fresh market", for: "Groceries, bakeries, organic", primaryColor: "#14532d", accentColor: "#a3e635", fontStyle: "friendly", buttonStyle: "pill" },
  { id: "ocean", name: "Ocean", for: "Travel, hotels, services", primaryColor: "#0c4a6e", accentColor: "#38bdf8", fontStyle: "modern", buttonStyle: "rounded" },
  { id: "midnight", name: "Midnight luxe", for: "Jewellery, premium brands", primaryColor: "#111827", accentColor: "#d4af37", fontStyle: "classic", buttonStyle: "square" },
  { id: "playful", name: "Playful", for: "Toys, kids, sweets", primaryColor: "#4c1d95", accentColor: "#facc15", fontStyle: "friendly", buttonStyle: "pill" },
  { id: "mono", name: "Minimal", for: "Studios, clothing, anything modern", primaryColor: "#18181b", accentColor: "#e4e4e7", fontStyle: "modern", buttonStyle: "square" },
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
  };
}
