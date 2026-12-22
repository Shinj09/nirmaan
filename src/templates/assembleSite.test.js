import { describe, it, expect } from "vitest";
import { assemble } from "./assembleSite.js";
import { validateSite } from "./schema.js";

const business = { name: "Glow Cosmetics", phone: "9812345678", location: "Kathmandu", description: "Skincare shop" };
const ai = {
  hero: { heading: "Korean skincare, delivered", buttonText: "Shop on WhatsApp" },
  theme: { primaryColor: "#123456", accentColor: "#f4a7b9", fontStyle: "classic", buttonStyle: "square" },
  social: { instagram: "@glow.ktm", facebook: "https://evil.example.com/x", tiktok: "" },
  email: "hello@glow.com.np",
};

describe("assemble", () => {
  it("keeps the links the owner typed, as full links, and drops fake ones", () => {
    const site = assemble(ai, business, null);
    expect(site.contact.instagram).toBe("https://www.instagram.com/glow.ktm");
    expect(site.contact.facebook).toBe("");
    expect(site.contact.email).toBe("hello@glow.com.np");
    expect(validateSite(site).ok).toBe(true);
  });

  it("keeps saved links when the AI gives none", () => {
    const existing = { contact: { facebook: "https://www.facebook.com/glowktm", email: "old@glow.com" }, sections: [] };
    const site = assemble({ ...ai, social: {}, email: "not an email" }, business, existing);
    expect(site.contact.facebook).toBe("https://www.facebook.com/glowktm");
    expect(site.contact.email).toBe("old@glow.com");
  });

  it("uses the AI's button shape, and a chosen theme wins over the AI's colours", () => {
    expect(assemble(ai, business, null).theme.buttonStyle).toBe("square");
    const themed = assemble(ai, business, null, "blush");
    expect(themed.theme.preset).toBe("blush");
    expect(themed.theme.primaryColor).toBe("#6b1d3a");
    expect(themed.theme.buttonStyle).toBe("pill");
  });

  it("builds a valid site from an empty answer", () => {
    expect(validateSite(assemble({}, business, null)).ok).toBe(true);
  });

  it("keeps the owner's shop sections when the AI rebuilds the website", () => {
    const banner = { type: "promoBanner", heading: "Festival offer", text: "", buttonText: "See products", buttonLink: "#menu", imageUrl: "" };
    const tiles = { type: "categoryTiles", heading: "Browse" };
    const grid = { type: "productGrid", heading: "Shop all", intro: "", search: true, filters: false };
    const existing = { contact: {}, sections: [{ type: "hero", heading: "Old" }, grid, tiles, banner] };
    const site = assemble(ai, business, existing);
    const types = site.sections.map((s) => s.type);
    expect(types[1]).toBe("promoBanner"); // the offer stays right under the banner
    expect(types.indexOf("categoryTiles")).toBeLessThan(types.indexOf("productGrid"));
    expect(site.sections.find((s) => s.type === "productGrid")).toEqual(grid);
    expect(site.sections.find((s) => s.type === "promoBanner")).toEqual(banner);
    expect(validateSite(site).ok).toBe(true);
  });
});
