import { describe, it, expect } from "vitest";
import { buildLink, numberProblem, parseLink, splitNumber } from "./links.js";

describe("button links", () => {
  it("builds WhatsApp and call links from a country and a local number", () => {
    expect(buildLink({ kind: "whatsapp", country: "977", number: "981-234 5678" })).toBe("https://wa.me/9779812345678");
    expect(buildLink({ kind: "call", country: "91", number: "098765 43210" })).toBe("tel:+919876543210");
  });

  it("reads saved links back into the picker", () => {
    expect(parseLink("https://wa.me/9779812345678")).toMatchObject({ kind: "whatsapp", country: "977", number: "9812345678" });
    expect(parseLink("tel:+919876543210")).toMatchObject({ kind: "call", country: "91", number: "9876543210" });
    expect(parseLink("tel:98XXXXXXXX")).toMatchObject({ kind: "call", country: "977" });
    expect(parseLink("#contact").kind).toBe("contact");
    expect(parseLink("").kind).toBe("contact");
    expect(parseLink("#menu").kind).toBe("products");
    expect(buildLink({ kind: "products" })).toBe("#menu");
    expect(parseLink("https://www.facebook.com/glowwithnitika/")).toMatchObject({ kind: "facebook", value: "glowwithnitika" });
    expect(parseLink("https://instagram.com/@glow")).toMatchObject({ kind: "instagram", value: "glow" });
    expect(parseLink("https://example.com/a")).toMatchObject({ kind: "web", value: "https://example.com/a" });
  });

  it("round-trips every kind", () => {
    for (const l of ["#contact", "#enquire", "#menu", "https://wa.me/9779812345678", "tel:+9779812345678", "mailto:a@b.np",
      "https://www.facebook.com/glow", "https://www.instagram.com/glow", "https://www.tiktok.com/@glow", "https://example.com/x"]) {
      expect(buildLink(parseLink(l))).toBe(l);
    }
  });

  it("turns handles and bare addresses into safe https links", () => {
    expect(buildLink({ kind: "instagram", value: "@glow.nitika" })).toBe("https://www.instagram.com/glow.nitika");
    expect(buildLink({ kind: "facebook", value: "http://facebook.com/glow" })).toBe("https://facebook.com/glow");
    expect(buildLink({ kind: "web", value: "example.com" })).toBe("https://example.com");
    expect(buildLink({ kind: "web", value: "http://example.com" })).toBe("https://example.com");
  });

  it("checks phone numbers", () => {
    expect(numberProblem("")).not.toBe("");
    expect(numberProblem("123")).not.toBe("");
    expect(numberProblem("9812345678")).toBe("");
    expect(splitNumber("12025550123")).toEqual({ country: "1", number: "2025550123" });
  });
});
