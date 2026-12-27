// Pages of a website. All sections stay in ONE list; a section with `page: "about"` is on the About page and
// a section without a page is on Home. `site.pages` lists the other pages in menu order. Older websites have
// neither, so they stay one page.

export const MAX_PAGES = 8; // Home included
export const HOME = "";
// These addresses belong to other parts of a business website (/s/shop/book ...).
export const RESERVED_SLUGS = ["apply", "book", "order", "home"];
export const PAGE_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The page a section is on ("" is Home). */
export const pageOf = (section) => section?.page || HOME;

/** Every page in menu order, Home first. */
export function pageList(site) {
  return [{ slug: HOME, title: "Home" }, ...(Array.isArray(site?.pages) ? site.pages : [])];
}

/** An address for a page title: "About us" is "about-us". Titles without English letters get "page-2". */
export function pageSlug(title, taken = []) {
  const base = String(title || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
  const used = new Set([...taken, ...RESERVED_SLUGS]);
  if (base && !used.has(base)) return base;
  for (let n = 2; ; n++) {
    const next = (base || "page") + "-" + n;
    if (!used.has(next)) return next;
  }
}

/** Whether a section draws anything for visitors. Empty lists are not drawn. */
export function sectionShows(s, products = []) {
  if (s.type === "gallery") return s.images.length > 0;
  if (s.type === "hours") return s.rows.length > 0;
  if (s.type === "team") return s.members.length > 0;
  if (s.type === "productGrid") return products.length > 0;
  if (s.type === "categoryTiles") return products.some((p) => p.category);
  if (Array.isArray(s.items)) return s.items.length > 0;
  return true;
}

/** Pages for the menu: Home, and every page with something on it. */
export function visiblePages(site, products = []) {
  return pageList(site).filter((p) => p.slug === HOME || site.sections.some((s) => pageOf(s) === p.slug && sectionShows(s, products)));
}

// The place a link jumps to, for each kind of section.
const ANCHORS = {
  about: "#about", services: "#services", itemList: "#menu", productGrid: "#menu", team: "#team", notices: "#notices",
  gallery: "#gallery", faq: "#faq", hours: "#hours", enquiry: "#enquire", contact: "#contact", steps: "#process", testimonials: "#reviews",
};

/** Where a section can be jumped to ("#faq"), or "" when it has no such place. */
export const anchorOf = (section) => ANCHORS[section.type] ?? "";

/** The page that has the section a "#link" jumps to: the current page when it is there, otherwise the first one. Null when no page has it. */
export function pageWithAnchor(site, anchor, current, products = []) {
  if (anchor.startsWith("#page/")) {
    const slug = anchor.slice(6);
    return pageList(site).some((p) => p.slug === slug) ? slug : HOME;
  }
  // "#menu-group-2" is a category and "#item-..." one item inside the item list.
  const wanted = anchor.startsWith("#menu") || anchor.startsWith("#item-") ? "#menu" : anchor;
  const on = site.sections.filter((s) => ANCHORS[s.type] === wanted && sectionShows(s, products)).map(pageOf);
  // Items without an item-list section of their own are drawn on Home.
  if (wanted === "#menu" && products.length > 0 && !site.sections.some((s) => s.type === "productGrid")) on.push(HOME);
  if (on.length === 0) return null;
  return on.includes(current) ? current : on[0];
}

// ---------- Changing pages in the editor (each returns a new site) ----------

export function addPage(site, title) {
  const pages = site.pages || [];
  const clean = String(title || "").trim().slice(0, 40);
  if (!clean || pages.length >= MAX_PAGES - 1) return site;
  return { ...site, pages: [...pages, { slug: pageSlug(clean, pages.map((p) => p.slug)), title: clean }] };
}

export function renamePage(site, slug, title) {
  return { ...site, pages: (site.pages || []).map((p) => (p.slug === slug ? { ...p, title } : p)) };
}

export function movePage(site, slug, dir) {
  const pages = [...(site.pages || [])];
  const i = pages.findIndex((p) => p.slug === slug);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= pages.length) return site;
  [pages[i], pages[j]] = [pages[j], pages[i]];
  return { ...site, pages };
}

/** Puts a section on another page. */
export function setPage(section, slug) {
  const next = { ...section };
  if (slug) next.page = slug;
  else delete next.page;
  return next;
}

/** Removes a page. Its sections move to Home, so nothing the owner wrote is lost. */
export function removePage(site, slug) {
  return {
    ...site,
    pages: (site.pages || []).filter((p) => p.slug !== slug),
    sections: site.sections.map((s) => (pageOf(s) === slug ? setPage(s, HOME) : s)),
  };
}

/** The place in the whole list of the section above (-1) or below (1) on the same page, or -1. */
export function neighbour(sections, i, dir) {
  for (let j = i + dir; j >= 0 && j < sections.length; j += dir) if (pageOf(sections[j]) === pageOf(sections[i])) return j;
  return -1;
}

// ---------- Planning pages ----------

// Kinds of content a page can be planned with. "products" is the item list from the products page.
// The banner, offers, numbers, highlights and category tiles always stay on Home.
export const PLAN_PARTS = ["about", "services", "steps", "team", "testimonials", "gallery", "itemList", "notices", "hours", "faq", "enquiry", "contact", "products"];

const PLANS = {
  food: [["Menu", ["products", "itemList"]], ["Gallery", ["gallery"]], ["About", ["about", "team", "testimonials"]], ["Contact", ["hours", "faq", "enquiry", "contact"]]],
  store: [["Shop", ["products", "itemList"]], ["About", ["about", "team", "testimonials", "gallery"]], ["Contact", ["hours", "faq", "enquiry", "contact"]]],
  school: [["About", ["about", "team", "testimonials", "gallery"]], ["Programmes", ["services", "products", "itemList"]], ["Admissions", ["steps", "enquiry", "faq"]], ["Notices", ["notices"]], ["Contact", ["hours", "contact"]]],
  consultancy: [["Services", ["services", "products", "itemList"]], ["About", ["about", "team", "testimonials", "gallery"]], ["Book", ["steps", "enquiry", "faq"]], ["Contact", ["hours", "contact"]]],
  general: [["What we offer", ["services", "products", "itemList"]], ["About", ["about", "team", "testimonials", "gallery"]], ["Contact", ["hours", "faq", "enquiry", "contact"]]],
};

/** The usual pages for a kind of business. */
export function defaultPlan(industry) {
  return (PLANS[industry] || PLANS.general).map(([title, sections]) => ({ title, sections }));
}

/** A page plan from the AI, checked: [{ title, sections }]. Null when it did not send one (an empty list means one page). */
export function cleanPlan(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const plan = [];
  for (const p of raw) {
    const title = typeof p?.title === "string" ? p.title.trim().slice(0, 40) : "";
    const sections = (Array.isArray(p?.sections) ? p.sections : []).filter((t) => PLAN_PARTS.includes(t) && !seen.has(t));
    if (!title || /^home$/i.test(title) || sections.length === 0) continue;
    sections.forEach((t) => seen.add(t));
    plan.push({ title, sections: [...new Set(sections)] });
    if (plan.length === MAX_PAGES - 1) break;
  }
  return plan;
}

/**
 * Spreads the sections of a website over pages. Pages that would have nothing on them are left out, and Home
 * never ends up with only a banner.
 * productList: the item-list section to add when the plan has a page for products and the website has none.
 */
export function applyPlan(site, plan, productList = null) {
  let sections = site.sections.map((s) => setPage(s, HOME));
  if (productList && plan.some((p) => p.sections.includes("products"))) {
    const extra = [];
    if (!sections.some((s) => s.type === "categoryTiles")) extra.push({ type: "categoryTiles", heading: "Browse by category" });
    if (!sections.some((s) => s.type === "productGrid")) extra.push(productList);
    const at = sections.findIndex((s) => s.type === "contact");
    const pos = at === -1 ? sections.length : at;
    sections = [...sections.slice(0, pos), ...extra, ...sections.slice(pos)];
  }
  const pages = [];
  for (const p of plan) {
    const types = p.sections.map((t) => (t === "products" ? "productGrid" : t));
    if (!sections.some((s) => types.includes(s.type) && pageOf(s) === HOME)) continue;
    const slug = pageSlug(p.title, pages.map((x) => x.slug));
    pages.push({ slug, title: p.title });
    sections = sections.map((s) => (types.includes(s.type) && pageOf(s) === HOME ? setPage(s, slug) : s));
  }
  // A Home with only a banner looks unfinished: the first About text comes back to it.
  if (pages.length && !sections.some((s) => pageOf(s) === HOME && s.type !== "hero" && s.type !== "categoryTiles")) {
    const i = sections.findIndex((s) => s.type === "about");
    if (i !== -1) sections[i] = setPage(sections[i], HOME);
  }
  const used = new Set(sections.map(pageOf));
  return { ...site, pages: pages.filter((p) => used.has(p.slug)), sections };
}

/** Keeps the pages of the website before a rebuild: every section goes back to the page its kind was on. */
export function keepPages(site, before) {
  const pages = before?.pages || [];
  if (pages.length === 0) return site;
  const nth = {};
  const sections = site.sections.map((s) => {
    const n = (nth[s.type] = (nth[s.type] ?? -1) + 1);
    const same = before.sections.filter((x) => x.type === s.type);
    const old = same[n] || same[same.length - 1];
    return old ? setPage(s, pageOf(old)) : s;
  });
  const used = new Set(sections.map(pageOf));
  return { ...site, pages: pages.filter((p) => used.has(p.slug)), sections };
}
