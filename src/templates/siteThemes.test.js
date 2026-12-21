import { describe, it, expect } from "vitest";
import { SITE_THEMES, themeFromPreset } from "./siteThemes.js";
import { contrast } from "../utils/color.js";
import { validateSite } from "./schema.js";
import { sampleRestaurant } from "./sampleRestaurant.js";

describe("website themes", () => {
  it.each(SITE_THEMES.map((t) => [t.id, t]))("%s: white text is readable on the main colour", (_id, t) => {
    expect(contrast("#ffffff", t.primaryColor)).toBeGreaterThanOrEqual(4.5);
  });

  it("every theme gives a website that passes validation", () => {
    for (const t of SITE_THEMES) {
      const site = structuredClone(sampleRestaurant);
      site.theme = { ...site.theme, ...themeFromPreset(t.id) };
      const result = validateSite(site);
      expect(result.ok, t.id + ": " + JSON.stringify(result.errors)).toBe(true);
    }
  });

  it("an unknown theme gives nothing", () => {
    expect(themeFromPreset("nope")).toBeNull();
  });
});

describe("website schema v2 fields", () => {
  it("an older website without the new fields still loads, with the old look", () => {
    const site = structuredClone(sampleRestaurant);
    delete site.theme.buttonStyle;
    delete site.theme.buttonColor;
    const result = validateSite(site);
    expect(result.ok).toBe(true);
    expect(result.data.theme.buttonStyle).toBe("pill");
    expect(result.data.theme.buttonColor).toBe("accent");
    expect(result.data.contact.facebook).toBe("");
  });

  it("refuses a social link that points somewhere else", () => {
    const site = structuredClone(sampleRestaurant);
    site.contact.facebook = "https://evil.example.com/page";
    expect(validateSite(site).ok).toBe(false);
  });
});
