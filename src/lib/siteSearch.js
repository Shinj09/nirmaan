import { anchorOf, pageList, pageOf, sectionShows } from "../templates/sitePages.js";

const clean = (t) => String(t ?? "").toLowerCase().replace(/\s+/g, " ").trim();

// Every text a visitor can read in a section. Links, photo addresses and settings are not text.
const HIDDEN = /url|link|image|photo|^(type|page|kind|icon|layout|search|filters)$/i;
function textOf(value) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textOf);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (HIDDEN.test(k) ? [] : textOf(v)));
  return [];
}

/**
 * What a visitor finds on a business website: items first, then places on its pages. Every word must match.
 * @returns {{ items: any[], places: { title: string, page: string, anchor: string, text: string }[] }}
 */
export function searchSite(site, products, query, most = 6) {
  const words = clean(query).split(" ").filter(Boolean);
  if (!words.length) return { items: [], places: [] };
  const has = (texts) => {
    const all = clean(texts.join(" "));
    return words.every((w) => all.includes(w));
  };
  // A name that matches comes before an item that only mentions the words.
  const found = products.filter((p) => has([p.name, p.brand, p.category, p.description]));
  const items = [...found.filter((p) => has([p.name])), ...found.filter((p) => !has([p.name]))].slice(0, most);

  const titles = new Map(pageList(site).map((p) => [p.slug, p.title]));
  const places = [];
  for (const s of site.sections) {
    const anchor = anchorOf(s);
    if (!anchor || s.type === "productGrid" || !sectionShows(s, products)) continue;
    const texts = textOf(s);
    if (s.type === "contact") texts.push("contact", site.contact.address, site.contact.phone);
    if (!has(texts)) continue;
    const page = titles.get(pageOf(s)) ?? "";
    const text = texts.find((t) => t !== s.heading && words.some((w) => clean(t).includes(w))) ?? "";
    if (!places.some((p) => p.anchor === anchor)) places.push({ title: s.heading || page, page, anchor, text: text.slice(0, 90) });
  }
  return { items, places: places.slice(0, most) };
}
