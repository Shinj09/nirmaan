// Plain-code helpers for the AI builder chat. They make the assistant honest and handy:
//  - findLinks: Facebook / Instagram / TikTok links and an email the owner typed are used as typed.
//  - placePhotos: photos the owner added in the chat go where the AI suggests, and NEVER disappear:
//    any photo the AI did not place goes into the gallery.
//  - describeChanges: the reply after a build lists what REALLY changed, worked out by comparing
//    the website before and after. The AI's own sentence is not shown, so it cannot claim a change
//    that did not happen.
//  - siteSummary: a short, data-only description of the current draft, so the AI knows what is there.
import { normalizeSocial, SOCIAL_SITES } from "./social.js";
import { LAYOUT_IDS } from "./siteLayout.js";
import { pageList, pageOf } from "./sitePages.js";

const EMAIL = /[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[A-Za-z]{2,}/;
const URL_RE = /(?<![\w./@-])(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|instagram\.com|tiktok\.com)\/[^\s<>"')]+/gi;
// "insta @glow.np", "tiktok: @glow", "fb @glowshop"
const HANDLE_RE = /\b(facebook|fb|instagram|insta|ig|tiktok|tik tok)\b[\s:-]*(?:page|id|is)?[\s:-]*@([A-Za-z0-9._-]{2,60})/gi;
const WORD_KIND = { facebook: "facebook", fb: "facebook", instagram: "instagram", insta: "instagram", ig: "instagram", tiktok: "tiktok", "tik tok": "tiktok" };

/**
 * Links and an email typed in one chat message.
 * @param {string} text
 * @returns {{ facebook?: string, instagram?: string, tiktok?: string, email?: string }}
 */
export function findLinks(text) {
  /** @type {Record<string, string>} */
  const out = {};
  const t = typeof text === "string" ? text.slice(0, 2000) : "";
  for (const m of t.matchAll(URL_RE)) {
    const raw = m[0].replace(/[.,!?]+$/, "");
    for (const kind of Object.keys(SOCIAL_SITES)) {
      if (out[kind]) continue;
      const link = normalizeSocial(kind, /^https?:/i.test(raw) ? raw : "https://" + raw);
      if (link) out[kind] = link;
    }
  }
  for (const m of t.matchAll(HANDLE_RE)) {
    const kind = WORD_KIND[m[1].toLowerCase()];
    if (kind && !out[kind]) {
      const link = normalizeSocial(kind, "@" + m[2].replace(/[.]+$/, ""));
      if (link) out[kind] = link;
    }
  }
  const email = t.match(EMAIL);
  if (email && email[0].length <= 100) out.email = email[0].replace(/[.]+$/, "");
  return out;
}

/** Puts links into a website config's contact details. Returns a new config. */
export function applyLinks(site, links) {
  if (!site || !links || Object.keys(links).length === 0) return site;
  return { ...site, contact: { ...site.contact, ...links } };
}

/**
 * Photos the owner added in the chat, placed where the AI suggested.
 * placement: { hero?: id, about?: id, gallery?: [{ id, caption }] } (ids like "photo1").
 * photos: [{ id, url }] uploaded in this conversation and not yet placed.
 * Only ids from `photos` are used, so the AI can never insert a link of its own.
 */
export function placePhotos(site, placement, photos) {
  if (!site || !Array.isArray(photos) || photos.length === 0) return site;
  const byId = new Map(photos.map((p) => [p.id, p.url]));
  const used = new Set();
  const take = (id) => {
    if (typeof id !== "string" || !byId.has(id) || used.has(id)) return "";
    used.add(id);
    return byId.get(id);
  };
  const p = placement && typeof placement === "object" ? placement : {};
  const sections = site.sections.map((s) => ({ ...s }));

  const heroUrl = take(p.hero);
  const hero = sections.find((s) => s.type === "hero");
  if (hero && heroUrl) hero.imageUrl = heroUrl;

  const aboutUrl = take(p.about);
  const about = sections.find((s) => s.type === "about");
  if (about && aboutUrl) about.imageUrl = aboutUrl;

  /** @type {{url: string, caption: string}[]} */
  const fresh = [];
  for (const g of Array.isArray(p.gallery) ? p.gallery : []) {
    const url = take(g?.id);
    if (url) fresh.push({ url, caption: typeof g?.caption === "string" ? g.caption.trim().slice(0, 100) : "" });
  }
  // Nothing the owner uploaded is lost: photos the AI did not place go into the gallery.
  for (const ph of photos) if (!used.has(ph.id)) fresh.push({ url: ph.url, caption: "" });

  if (fresh.length) {
    let gallery = sections.find((s) => s.type === "gallery");
    if (!gallery) {
      gallery = { type: "gallery", heading: "Gallery", images: [] };
      const at = sections.findIndex((s) => s.type === "contact");
      sections.splice(at < 0 ? sections.length : at, 0, gallery);
    }
    gallery.images = [...fresh, ...(gallery.images || [])].slice(0, 12);
  }
  return { ...site, sections };
}

const LABEL = {
  hero: "banner", about: "about section", highlights: "highlights", gallery: "photo gallery", itemList: "price list",
  hours: "opening hours", contact: "contact section", services: "services", steps: "steps", team: "team",
  testimonials: "reviews", faq: "questions and answers", stats: "key numbers", notices: "notices",
  cta: "call to action", enquiry: "enquiry form",
  productGrid: "item list with search", categoryTiles: "category tiles", promoBanner: "offer banner",
};
const NE_LABEL = {
  hero: "ब्यानर", about: "हाम्रोबारे खण्ड", highlights: "विशेषताहरू", gallery: "फोटो ग्यालरी", itemList: "मूल्य सूची",
  hours: "खुल्ने समय", contact: "सम्पर्क खण्ड", services: "सेवाहरू", steps: "चरणहरू", team: "टिम",
  testimonials: "समीक्षाहरू", faq: "प्रश्नोत्तर", stats: "मुख्य अंकहरू", notices: "सूचनाहरू",
  cta: "आह्वान", enquiry: "सोधपुछ फारम",
  productGrid: "खोजसहितको सूची", categoryTiles: "श्रेणी टाइलहरू", promoBanner: "अफर ब्यानर",
};
const SOCIAL_LABEL = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", email: "email" };

const count = (site, type) => (site?.sections || []).filter((s) => s.type === type).length;
const photosIn = (site) => (site?.sections || []).filter((s) => s.type === "gallery").reduce((n, g) => n + (g.images?.length || 0), 0);
const imageOf = (site, type) => (site?.sections || []).find((s) => s.type === type)?.imageUrl || "";
// The words of the sections of the given types (photos left out), to see if text was rewritten.
const textOf = (site, types) =>
  JSON.stringify((site?.sections || []).filter((s) => types.has(s.type)).map((s) => ({ ...s, images: undefined, imageUrl: undefined, page: undefined })));

/**
 * What really changed between two versions of the website, as short lines for the chat.
 * before may be null (the first build).
 * @returns {string[]}
 */
export function describeChanges(before, after, language = "en") {
  const ne = language === "ne";
  const L = ne ? NE_LABEL : LABEL;
  if (!after) return [];
  if (!before) {
    const n = after.sections.length;
    const pages = pageList(after);
    if (pages.length > 1) {
      const names = pages.map((p) => p.title).join(", ");
      return [ne ? pages.length + " पृष्ठसहित पहिलो संस्करण तयार भयो: " + names : "First version ready, with " + pages.length + " pages: " + names];
    }
    return [ne ? n + " खण्डसहित पहिलो संस्करण तयार भयो" : "First version ready, with " + n + " sections"];
  }
  /** @type {string[]} */
  const lines = [];
  for (const type of Object.keys(LABEL)) {
    const a = count(before, type);
    const b = count(after, type);
    if (b > a) lines.push(ne ? L[type] + " थपियो" : "Added " + (b - a > 1 ? b - a + " " : "") + L[type]);
    if (b < a) lines.push(ne ? L[type] + " हटाइयो" : "Removed " + L[type]);
  }
  const names = (site) => pageList(site).map((p) => p.title);
  const added = names(after).filter((t) => !names(before).includes(t));
  const gone = names(before).filter((t) => !names(after).includes(t));
  if (added.length) lines.push((ne ? "नयाँ पृष्ठ: " : "New page" + (added.length > 1 ? "s" : "") + ": ") + added.join(", "));
  if (gone.length) lines.push((ne ? "हटाइएको पृष्ठ: " : "Removed page" + (gone.length > 1 ? "s" : "") + ": ") + gone.join(", "));
  const morePhotos = photosIn(after) - photosIn(before);
  if (morePhotos > 0 && count(after, "gallery") <= count(before, "gallery")) {
    lines.push(ne ? "ग्यालरीमा " + morePhotos + " फोटो थपियो" : "Added " + morePhotos + " photo" + (morePhotos > 1 ? "s" : "") + " to the gallery");
  }
  if (imageOf(after, "hero") && imageOf(after, "hero") !== imageOf(before, "hero")) lines.push(ne ? "ब्यानरमा नयाँ फोटो" : "New banner photo");
  if (imageOf(after, "about") && imageOf(after, "about") !== imageOf(before, "about")) lines.push(ne ? "हाम्रोबारे खण्डमा फोटो" : "Photo in the about section");
  const t1 = before.theme || {};
  const t2 = after.theme || {};
  if (t1.primaryColor !== t2.primaryColor || t1.accentColor !== t2.accentColor) lines.push(ne ? "रङ परिवर्तन भयो" : "New colours");
  if (t1.fontStyle !== t2.fontStyle) lines.push(ne ? "अक्षरको शैली परिवर्तन भयो" : "New font style");
  if (t1.buttonStyle !== t2.buttonStyle) lines.push(ne ? "बटनको आकार परिवर्तन भयो" : "New button shape");
  if (Object.keys(LAYOUT_IDS).some((k) => (t1[k] || LAYOUT_IDS[k][0]) !== (t2[k] || LAYOUT_IDS[k][0]))) lines.push(ne ? "नयाँ लेआउट" : "New layout");
  for (const k of Object.keys(SOCIAL_LABEL)) {
    const a = before.contact?.[k] || "";
    const b = after.contact?.[k] || "";
    if (b && b !== a) lines.push(ne ? SOCIAL_LABEL[k] + " लिङ्क थपियो" : (a ? "Updated " : "Added ") + SOCIAL_LABEL[k] + (k === "email" ? "" : " link"));
  }
  const structural = lines.length;
  // Only sections that were already there count: a new section is reported above, not as "text".
  const shared = new Set(before.sections.map((s) => s.type).filter((t) => count(after, t) > 0));
  if (textOf(before, shared) !== textOf(after, shared) || before.brand?.tagline !== after.brand?.tagline) {
    lines.push(ne ? "लेखाइ अद्यावधिक भयो" : structural ? "Text updated" : "Rewrote the text");
  }
  return lines;
}

/**
 * A short, data-only summary of the current draft for the AI (section types and photo counts).
 * @returns {{ sections: string[], pages: {slug: string, sections: string[]}[], theme: Record<string, string>, galleryPhotos: number, heroPhoto: boolean, aboutPhoto: boolean }}
 */
export function siteSummary(site) {
  return {
    sections: (site?.sections || []).map((s) => s.type).slice(0, 40),
    pages: (site?.pages || []).map((p) => ({ slug: p.slug, sections: site.sections.filter((s) => pageOf(s) === p.slug).map((s) => s.type) })),
    theme: Object.fromEntries(["primaryColor", "accentColor", "fontStyle", "buttonStyle"].map((k) => [k, site?.theme?.[k] || ""])),
    galleryPhotos: photosIn(site),
    heroPhoto: Boolean(imageOf(site, "hero")),
    aboutPhoto: Boolean(imageOf(site, "about")),
  };
}
