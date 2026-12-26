import { describe, expect, it } from "vitest";
import { sampleRestaurant } from "./sampleRestaurant.js";
import { validateSite } from "./schema.js";
import { assemble } from "./assembleSite.js";
import { polishSite } from "./designPolish.js";
import { siteSummary, describeChanges } from "./chatBuild.js";
import { LAYOUT_DEFAULTS, LAYOUT_IDS, cleanLayout } from "./siteLayout.js";
import { LAYOUT_IDS as AI_LAYOUT_IDS, cleanBrief } from "../../supabase/functions/_shared/ai-clean.ts";
import {
  HOME, MAX_PAGES, addPage, applyPlan, cleanPlan, defaultPlan, movePage, neighbour, pageList, pageOf, pageSlug, pageWithAnchor,
  removePage, renamePage, visiblePages,
} from "./sitePages.js";

/** @returns {any} */
const site = () => structuredClone(sampleRestaurant);
const boutique = { name: "Maya Boutique", business_type: "boutique", phone: "9812345678", location: "Patan", description: "Handmade kurtas." };
const answer = { hero: { heading: "Kurtas made for you" }, about: { heading: "Our story", body: "Since the first stitch." }, highlights: { heading: "Why us", items: [{ title: "Handmade", text: "" }] } };

describe("the website format", () => {
  it("keeps an older one-page website exactly one page, with the plain look", () => {
    const { ok, data } = validateSite(site());
    expect(ok).toBe(true);
    expect(data.pages).toBeUndefined();
    expect(data.sections.every((s) => !("page" in s))).toBe(true);
    expect(data.theme).toMatchObject(LAYOUT_DEFAULTS);
  });
  it("refuses reserved, repeated and strange page addresses, unknown pages and an empty Home", () => {
    const withPages = (pages, patch = {}) => validateSite({ ...site(), pages, ...patch }).ok;
    expect(withPages([{ slug: "about", title: "About" }])).toBe(true);
    for (const slug of ["book", "apply", "order", "home", "A b", "../x", "a--b", ""]) expect(withPages([{ slug, title: "X" }])).toBe(false);
    expect(withPages([{ slug: "a", title: "A" }, { slug: "a", title: "B" }])).toBe(false);
    expect(withPages(Array.from({ length: MAX_PAGES }, (_, i) => ({ slug: "p" + i, title: "P" })))).toBe(false);
    expect(withPages([], { sections: [{ type: "contact", heading: "Hi", page: "gone" }] })).toBe(false);
    expect(withPages([{ slug: "a", title: "A" }], { sections: [{ type: "contact", heading: "Hi", page: "a" }] })).toBe(false);
  });
  it("refuses a design choice that does not exist", () => {
    const s = site();
    s.theme.heroStyle = "url(evil)";
    expect(validateSite(s).ok).toBe(false);
    expect(cleanLayout({ heroStyle: "url(evil)", surface: "dark", other: 1 })).toEqual({ surface: "dark" });
  });
  it("the AI function knows the same design choices as the app", () => {
    expect(AI_LAYOUT_IDS).toEqual(LAYOUT_IDS);
  });
});

describe("page addresses", () => {
  it("makes short safe addresses, avoiding taken and reserved ones", () => {
    expect(pageSlug("About us!")).toBe("about-us");
    expect(pageSlug("Book")).toBe("book-2");
    expect(pageSlug("Shop", ["shop"])).toBe("shop-2");
    expect(pageSlug("हाम्रो बारेमा")).toBe("page-2");
    expect(pageSlug("हाम्रो", ["page-2"])).toBe("page-3");
  });
});

describe("changing pages", () => {
  it("adds, renames (same address), moves and removes pages without losing sections", () => {
    let s = addPage(addPage(site(), "Gallery"), "About");
    expect(pageList(s).map((p) => p.slug)).toEqual(["", "gallery", "about"]);
    s = renamePage(s, "gallery", "Photos");
    expect(s.pages[0]).toEqual({ slug: "gallery", title: "Photos" });
    s = movePage(s, "about", -1);
    expect(s.pages.map((p) => p.slug)).toEqual(["about", "gallery"]);
    const count = s.sections.length;
    s.sections[1] = { ...s.sections[1], page: "about" };
    s = removePage(s, "about");
    expect(s.sections).toHaveLength(count);
    expect(s.sections.every((x) => pageOf(x) === HOME)).toBe(true);
    expect(validateSite(s).ok).toBe(true);
  });
  it("stops at the largest number of pages", () => {
    let s = site();
    for (let i = 0; i < 12; i++) s = addPage(s, "Page " + i);
    expect(pageList(s)).toHaveLength(MAX_PAGES);
  });
  it("finds the next section on the same page only", () => {
    const list = [{ type: "hero" }, { type: "about", page: "a" }, { type: "faq" }];
    expect(neighbour(list, 0, 1)).toBe(2);
    expect(neighbour(list, 1, 1)).toBe(-1);
    expect(neighbour(list, 0, -1)).toBe(-1);
  });
});

describe("links between pages", () => {
  it("finds the page a link jumps to", () => {
    const s = { pages: [{ slug: "contact", title: "Contact" }], sections: [{ type: "hero" }, { type: "contact", page: "contact" }] };
    expect(pageWithAnchor(s, "#contact", HOME)).toBe("contact");
    expect(pageWithAnchor(s, "#enquire", HOME)).toBeNull();
    expect(pageWithAnchor(s, "#menu", "contact", [{ id: 1 }])).toBe(HOME); // items without a section are on Home
    expect(pageWithAnchor(s, "#page/contact", HOME)).toBe("contact");
    expect(pageWithAnchor(s, "#page/gone", "contact")).toBe(HOME);
  });
  it("leaves pages without content out of the menu", () => {
    const s = { pages: [{ slug: "shop", title: "Shop" }, { slug: "team", title: "Team" }], sections: [{ type: "hero" }, { type: "productGrid", page: "shop" }, { type: "team", members: [], page: "team" }] };
    expect(visiblePages(s, []).map((p) => p.slug)).toEqual([HOME]);
    expect(visiblePages(s, [{ id: 1 }]).map((p) => p.slug)).toEqual([HOME, "shop"]);
  });
});

describe("planning pages", () => {
  it("drops anything in the AI's plan that is not known", () => {
    expect(cleanPlan(undefined)).toBeNull();
    expect(cleanPlan([])).toEqual([]);
    expect(cleanPlan([{ title: "Home", sections: ["about"] }, { title: "About", sections: ["about", "script", "about"] }, { title: "Again", sections: ["about"] }, "x", null]))
      .toEqual([{ title: "About", sections: ["about"] }]);
  });
  it("gives the first build of a boutique its own Shop page, valid and with a Home that is not empty", () => {
    const built = assemble(answer, boutique, null, "", { firstBuild: true });
    const { ok, data } = validateSite(built);
    expect(ok).toBe(true);
    expect(data.pages.map((p) => p.title)).toEqual(["Shop", "About", "Contact"]);
    expect(data.sections.find((s) => s.type === "productGrid").page).toBe("shop");
    expect(data.sections.filter((s) => pageOf(s) === HOME).map((s) => s.type)).toEqual(["hero", "highlights", "categoryTiles"]);
  });
  it("uses the AI's plan, keeps pages on a rebuild, and goes back to one page on request", () => {
    const first = assemble({ ...answer, pages: [{ title: "Our story", sections: ["about"] }, { title: "Visit", sections: ["contact"] }] }, boutique, null, "", { firstBuild: true });
    expect(first.pages.map((p) => p.slug)).toEqual(["our-story", "visit"]);
    const again = assemble(answer, boutique, first);
    expect(again.pages).toEqual(first.pages);
    expect(again.sections.find((s) => s.type === "contact").page).toBe("visit");
    const one = assemble({ ...answer, pages: [] }, boutique, first);
    expect(one.pages).toEqual([]);
    expect(one.sections.every((s) => pageOf(s) === HOME)).toBe(true);
  });
  it("does not give an existing one-page website pages on a later rebuild", () => {
    const before = assemble(answer, boutique, null);
    expect(assemble(answer, boutique, before).pages).toBeUndefined();
  });
  it("makes valid pages for every kind of business", () => {
    for (const industry of ["food", "store", "school", "consultancy", "general"]) {
      const s = { ...site(), industry };
      expect(validateSite(applyPlan(s, defaultPlan(industry))).ok).toBe(true);
    }
  });
});

describe("the look of an example", () => {
  const brief = cleanBrief(
    { palette: { primary: "#112233", accent: "#ffcc00" }, fontStyle: "classic", buttonStyle: "square", layout: { heroStyle: "split", surface: "dark", corners: "<b>" }, pages: ["about", "Brand Name Store"] },
    "example.com",
    true
  );
  it("passes on only known words, never the example's own", () => {
    expect(brief.layout).toEqual({ heroStyle: "split", surface: "dark" });
    expect(brief.pages).toEqual(["about"]);
    expect(brief.fromLink).toBe(true);
    expect(cleanBrief(brief, "example.com", true)).toEqual(brief); // it is sent back and checked again with every message
  });
  it("is used once, so the owner's later changes stay", () => {
    const built = assemble(answer, boutique, null, "", { firstBuild: true });
    const { site: first, notes } = polishSite(built, brief, true);
    expect(first.theme).toMatchObject({ primaryColor: "#112233", fontStyle: "classic", buttonStyle: "square", heroStyle: "split", surface: "dark" });
    expect(notes[0]).toContain("Text beside the photo");
    first.theme.surface = "light";
    const later = polishSite(assemble(answer, boutique, first), brief, false).site;
    expect(later.theme).toMatchObject({ heroStyle: "split", surface: "light" });
  });
  it("changes only what the owner asks for on a rebuild", () => {
    const first = assemble(answer, boutique, null, "blush");
    const next = assemble({ ...answer, theme: { surface: "dark" } }, boutique, first, "blush");
    expect(next.theme).toMatchObject({ preset: "blush", heroStyle: "split", surface: "dark" });
    expect(describeChanges(first, next)).toContain("New layout");
  });
  it("keeps the colours, font and buttons the AI leaves out of a small change", () => {
    const first = polishSite(assemble(answer, boutique, null, "", { firstBuild: true }), brief, true).site;
    const next = assemble({ ...answer, theme: { surface: "light" } }, boutique, first);
    expect(next.theme).toEqual({ ...first.theme, surface: "light" });
    expect(describeChanges(first, next)).toEqual(["New layout"]);
  });
  it("tells the AI which pages exist by address and section types only", () => {
    const s = assemble(answer, boutique, null, "", { firstBuild: true });
    expect(siteSummary(s).pages[0]).toEqual({ slug: "shop", sections: ["productGrid"] });
  });
});
