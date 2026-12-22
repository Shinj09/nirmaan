import { describe, it, expect } from "vitest";
import { validateSite } from "./schema.js";
import { sampleRestaurant } from "./sampleRestaurant.js";

// A fresh copy of the sample so one test cannot change another test's data.
const sample = () => structuredClone(sampleRestaurant);
const withHero = (patch) => {
  const site = sample();
  site.sections = [{ type: "hero", heading: "Hi", ...patch }];
  return site;
};

describe("validateSite", () => {
  it("accepts the sample restaurant website", () => {
    const result = validateSite(sample());
    expect(result.ok).toBe(true);
  });

  it("fills in defaults for optional fields", () => {
    const result = validateSite(withHero({}));
    expect(result.ok).toBe(true);
    const hero = /** @type {any} */ (result.data.sections[0]);
    expect(hero.buttonLink).toBe("#contact");
    expect(hero.imageUrl).toBe("");
  });

  describe("blocks dangerous links (XSS)", () => {
    for (const link of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "http://insecure.example.com",
    ]) {
      it(`rejects button link ${JSON.stringify(link)}`, () => {
        expect(validateSite(withHero({ buttonText: "Go", buttonLink: link })).ok).toBe(false);
      });
    }

    for (const link of ["#menu", "/s/my-shop", "https://wa.me/9779800000000", "tel:+9779800000000", "mailto:a@b.np"]) {
      it(`allows safe button link ${JSON.stringify(link)}`, () => {
        expect(validateSite(withHero({ buttonText: "Go", buttonLink: link })).ok).toBe(true);
      });
    }
  });

  // Known behaviour, not a bug: "//host" starts with "/", so it is accepted. The browser
  // opens it as https://host, which is no more dangerous than the https:// links we allow.
  it("accepts protocol-relative links like //example.com (same as an https link)", () => {
    expect(validateSite(withHero({ buttonText: "Go", buttonLink: "//example.com" })).ok).toBe(true);
  });

  it("rejects images that are not https", () => {
    expect(validateSite(withHero({ imageUrl: "http://example.com/a.jpg" })).ok).toBe(false);
    expect(validateSite(withHero({ imageUrl: "data:image/png;base64,AAAA" })).ok).toBe(false);
  });

  it("rejects section types the renderer does not know (e.g. raw HTML)", () => {
    const site = sample();
    site.sections = /** @type {any} */ ([{ type: "html", heading: "x", html: "<script>alert(1)</script>" }]);
    expect(validateSite(site).ok).toBe(false);
  });

  it("drops unknown extra fields instead of passing them to the renderer", () => {
    const site = withHero({ onClick: "alert(1)", dangerouslySetInnerHTML: { __html: "<b>x</b>" } });
    const result = validateSite(site);
    expect(result.ok).toBe(true);
    expect(result.data.sections[0]).not.toHaveProperty("onClick");
    expect(result.data.sections[0]).not.toHaveProperty("dangerouslySetInnerHTML");
  });

  it("rejects colours that are not #rrggbb (blocks CSS injection)", () => {
    const site = sample();
    site.theme.primaryColor = "red; background:url(https://evil.example)";
    expect(validateSite(site).ok).toBe(false);
  });

  it("limits the number of sections to 24", () => {
    const site = sample();
    site.sections = Array.from({ length: 25 }, () => ({ type: "about", heading: "A", body: "" }));
    expect(validateSite(site).ok).toBe(false);
  });

  describe("shop sections", () => {
    const withSections = (sections) => {
      const site = sample();
      site.sections = sections;
      return validateSite(site);
    };

    it("accepts the item list, category tiles and offer banner, and fills in their defaults", () => {
      const result = withSections([
        { type: "productGrid", heading: "Shop all" },
        { type: "categoryTiles", heading: "Browse" },
        { type: "promoBanner", heading: "Festival offer" },
      ]);
      expect(result.ok).toBe(true);
      const [grid, , banner] = /** @type {any[]} */ (result.data.sections);
      expect(grid).toMatchObject({ intro: "", search: true, filters: true });
      expect(banner).toMatchObject({ text: "", buttonText: "", buttonLink: "#menu", imageUrl: "" });
    });

    it("blocks dangerous offer-banner links and photos", () => {
      const banner = (patch) => withSections([{ type: "promoBanner", heading: "Offer", buttonText: "Go", ...patch }]).ok;
      expect(banner({ buttonLink: "javascript:alert(1)" })).toBe(false);
      expect(banner({ buttonLink: "http://insecure.example.com" })).toBe(false);
      expect(banner({ imageUrl: "http://insecure.example.com/a.png" })).toBe(false);
      expect(banner({ buttonLink: "#menu" })).toBe(true);
    });

    it("keeps the offer text and item-list intro short", () => {
      expect(withSections([{ type: "promoBanner", heading: "Offer", text: "x".repeat(241) }]).ok).toBe(false);
      expect(withSections([{ type: "productGrid", heading: "Shop", intro: "x".repeat(301) }]).ok).toBe(false);
      expect(withSections([{ type: "productGrid", heading: "" }]).ok).toBe(false);
    });
  });

  it("requires at least one section", () => {
    const site = sample();
    site.sections = [];
    expect(validateSite(site).ok).toBe(false);
  });

  it("returns readable error paths", () => {
    const site = sample();
    site.brand.name = "";
    const result = validateSite(site);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.startsWith("brand.name"))).toBe(true);
  });
});
