import { describe, it, expect } from "vitest";
import { applySectionOrder, polishSite, auditSite } from "./designPolish.js";
import { validateSite } from "./schema.js";
import { sampleRestaurant } from "./sampleRestaurant.js";
import { contrast } from "../utils/color.js";

const sample = () => validateSite(structuredClone(sampleRestaurant)).data;
const types = (site) => site.sections.map((s) => s.type);

describe("polishSite", () => {
  it("darkens a main colour that white text cannot be read on", () => {
    const site = sample();
    site.theme.primaryColor = "#ffee00"; // bright yellow
    const { site: out, notes } = polishSite(site);
    expect(contrast("#ffffff", out.theme.primaryColor)).toBeGreaterThanOrEqual(4.5);
    expect(notes.join(" ")).toMatch(/Darkened/);
  });

  it("lightens an accent colour that black button text cannot be read on", () => {
    const site = sample();
    site.theme.accentColor = "#1a1a40"; // very dark
    const { site: out } = polishSite(site);
    expect(contrast("#000000", out.theme.accentColor)).toBeGreaterThanOrEqual(4.5);
  });

  it("leaves good colours alone and says nothing", () => {
    const site = sample();
    site.theme.primaryColor = "#0f3b37";
    site.theme.accentColor = "#f5c542";
    const { site: out, notes } = polishSite(site);
    expect(out.theme).toEqual(site.theme);
    expect(notes).toEqual([]);
  });

  it("does not change the website it was given", () => {
    const site = sample();
    site.theme.primaryColor = "#ffee00";
    polishSite(site);
    expect(site.theme.primaryColor).toBe("#ffee00");
  });

  it("still produces a website that passes the safety schema", () => {
    const site = sample();
    site.theme.primaryColor = "#ffee00";
    expect(validateSite(polishSite(site, { sectionOrder: ["itemList", "about"] }).site).ok).toBe(true);
  });
});

describe("applySectionOrder", () => {
  const make = (...t) => t.map((type) => ({ type }));
  it("keeps the banner first and contact last", () => {
    const out = applySectionOrder(make("hero", "about", "gallery", "hours", "contact"), ["hours", "gallery", "about"]);
    expect(out.map((s) => s.type)).toEqual(["hero", "hours", "gallery", "about", "contact"]);
  });
  it("puts types the brief does not mention after the others, in their old order", () => {
    const out = applySectionOrder(make("hero", "about", "highlights", "gallery", "contact"), ["gallery"]);
    expect(out.map((s) => s.type)).toEqual(["hero", "gallery", "about", "highlights", "contact"]);
  });
  it("keeps two sections of the same type in their old order", () => {
    const out = applySectionOrder([{ type: "hero" }, { type: "about", id: 1 }, { type: "about", id: 2 }, { type: "contact" }], ["about"]);
    expect(out.map((s) => s.id)).toEqual([undefined, 1, 2, undefined]);
  });
  it("does nothing without an order", () => {
    const input = make("hero", "about", "contact");
    expect(applySectionOrder(input, [])).toBe(input);
    expect(applySectionOrder(input, undefined)).toBe(input);
  });
});

describe("auditSite", () => {
  it("flags a missing way to contact the business as a must-fix", () => {
    const site = sample();
    site.contact = { ...site.contact, phone: "", whatsapp: "", email: "", address: "x" };
    expect(auditSite(site).find((i) => i.id === "no-contact").level).toBe("fix");
  });

  it("flags a long headline, a long About text and a short search description", () => {
    const site = sample();
    const hero = site.sections.find((s) => s.type === "hero");
    hero.heading = "We serve the most delicious traditional Nepali food in the whole of Butwal city";
    site.sections.find((s) => s.type === "about").body = "word ".repeat(200);
    site.seo.description = "Food.";
    const ids = auditSite(site).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["long-headline", "long-about", "short-seo"]));
  });

  it("flags a banner button that points to a missing contact section", () => {
    const site = sample();
    site.sections = site.sections.filter((s) => s.type !== "contact");
    const hero = site.sections.find((s) => s.type === "hero");
    hero.buttonText = "Go";
    hero.buttonLink = "#contact";
    expect(auditSite(site).map((i) => i.id)).toContain("dead-button");
  });

  it("every issue has an id, a level and a message", () => {
    for (const i of auditSite(sample())) {
      expect(i.id).toBeTruthy();
      expect(["fix", "tip"]).toContain(i.level);
      expect(i.message.length).toBeGreaterThan(10);
    }
  });

  it("order of sections is unchanged by auditing", () => {
    const site = sample();
    const before = types(site);
    auditSite(site);
    expect(types(site)).toEqual(before);
  });
});
