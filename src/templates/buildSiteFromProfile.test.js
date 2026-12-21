import { describe, it, expect } from "vitest";
import { buildSiteFromProfile } from "./buildSiteFromProfile.js";

// Development fixture only: not a real business.
const business = (patch = {}) => ({
  name: "Test Momo House",
  business_type: "restaurant",
  description: "Steamed and fried momo.",
  location: "Butwal",
  phone: "9800000000",
  ...patch,
});

describe("buildSiteFromProfile", () => {
  it("builds a valid website from a normal profile", () => {
    const result = buildSiteFromProfile(business());
    expect(result.ok).toBe(true);
    expect(result.data.brand.name).toBe("Test Momo House");
    expect(result.data.sections.map((s) => s.type)).toEqual(["hero", "about", "contact"]);
  });

  it("turns a 10-digit Nepali mobile into a WhatsApp number with 977", () => {
    const { data } = buildSiteFromProfile(business({ phone: "980-000-0000" }));
    expect(data.contact.whatsapp).toBe("9779800000000");
    expect(/** @type {any} */ (data.sections[0]).buttonLink).toBe("https://wa.me/9779800000000");
  });

  it("falls back to #contact when the phone is not a mobile number", () => {
    const { data } = buildSiteFromProfile(business({ phone: "071-123456" }));
    expect(data.contact.whatsapp).toBe("");
    expect(/** @type {any} */ (data.sections[0]).buttonLink).toBe("#contact");
  });

  it("still produces a valid site when the profile is almost empty", () => {
    const result = buildSiteFromProfile({ name: "", business_type: null });
    expect(result.ok).toBe(true);
    expect(result.data.brand.name).toBe("My Business");
  });

  it("cuts over-long text instead of failing", () => {
    const result = buildSiteFromProfile(business({ name: "N".repeat(500), description: "D".repeat(5000) }));
    expect(result.ok).toBe(true);
    expect(result.data.seo.title.length).toBeLessThanOrEqual(70);
  });

  it("uses the default theme for unknown business types", () => {
    const { data } = buildSiteFromProfile(business({ business_type: "school" }));
    expect(data.theme.fontStyle).toBe("modern");
  });
});
