// The design choices of a website, besides its colours and font. Each one is a short fixed list, so whoever
// chooses (the owner, a ready-made look or the AI following an example website) can only pick a design that
// has been built and tested. The first option of every list is how websites looked before these choices
// existed, so older websites do not change.
// supabase/functions/_shared/ai-clean.ts repeats the ids for the AI; siteLayout.test.js checks they match.

export const LAYOUT_OPTIONS = [
  {
    key: "heroStyle",
    label: "Top banner",
    options: [["cover", "Full photo, text in the middle"], ["left", "Full photo, text on the left"], ["split", "Text beside the photo"], ["minimal", "Big text, photo below"], ["framed", "Photo in a frame"]],
  },
  { key: "headerStyle", label: "Menu bar", options: [["classic", "Name left, links right"], ["centered", "Name in the middle"], ["solid", "In your main colour"]] },
  { key: "surface", label: "Background", options: [["light", "White"], ["tint", "Soft tint of your colour"], ["dark", "Dark"]] },
  { key: "cardStyle", label: "Boxes", options: [["soft", "Soft"], ["outline", "Thin line"], ["flat", "Flat colour"], ["lifted", "Strong shadow"]] },
  { key: "corners", label: "Corners", options: [["round", "Very round"], ["soft", "Slightly round"], ["sharp", "Square"]] },
  { key: "spacing", label: "Space between sections", options: [["normal", "Normal"], ["compact", "Close together"], ["airy", "Lots of space"]] },
  { key: "headingStyle", label: "Headings", options: [["plain", "Plain"], ["caps", "CAPITALS"], ["serif", "Elegant"], ["heavy", "Extra bold"]] },
  { key: "headingAlign", label: "Heading position", options: [["center", "In the middle"], ["left", "On the left"]] },
  { key: "productStyle", label: "Item list", options: [["classic", "Boxes with details"], ["photo", "Tall photos, like a fashion shop"], ["compact", "Small boxes, many in a row"]] },
];

export const LAYOUT_IDS = Object.fromEntries(LAYOUT_OPTIONS.map((o) => [o.key, o.options.map(([id]) => id)]));
export const LAYOUT_DEFAULTS = Object.fromEntries(LAYOUT_OPTIONS.map((o) => [o.key, o.options[0][0]]));

/** Only the choices in `input` that exist. Anything else is dropped. */
export function cleanLayout(input) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!input || typeof input !== "object") return out;
  for (const [key, ids] of Object.entries(LAYOUT_IDS)) if (ids.includes(input[key])) out[key] = input[key];
  return out;
}

/** The label an owner sees for a choice, for example "Text beside the photo". */
export function layoutLabel(key, id) {
  return LAYOUT_OPTIONS.find((o) => o.key === key)?.options.find(([v]) => v === id)?.[1] || "";
}
