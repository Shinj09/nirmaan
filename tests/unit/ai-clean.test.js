import { describe, it, expect } from "vitest";
import {
  linksToPrompt,
  parseModelJson,
  parsePrice,
  cleanMenu,
  validateImages,
  cleanPhotoItems,
  validateInspirationUrl,
  cleanBrief,
  briefToPrompt,
  productsToPrompt,
  MAX_IMAGE_B64,
} from "../../supabase/functions/_shared/ai-clean.ts";

// Tiny fake "photos": only the first bytes matter to the checks.
const JPEG = "/9j/" + "A".repeat(100);
const PNG = "iVBOR" + "A".repeat(100);
const WEBP = "UklGR" + "A".repeat(100);

describe("parseModelJson", () => {
  it("reads plain JSON", () => expect(parseModelJson('{"a":1}')).toEqual({ a: 1 }));
  it("reads JSON inside code fences", () => expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 }));
  it("finds JSON surrounded by chatter", () => expect(parseModelJson('Sure! {"a":1} Hope that helps')).toEqual({ a: 1 }));
  it("returns null for rubbish, arrays and empty text", () => {
    expect(parseModelJson("no json here")).toBeNull();
    expect(parseModelJson("[1,2]")).toBeNull();
    expect(parseModelJson("")).toBeNull();
  });
});

describe("parsePrice", () => {
  it("understands common price writing", () => {
    expect(parsePrice(180)).toBe(180);
    expect(parsePrice("Rs. 1,200")).toBe(1200);
    expect(parsePrice("99.5")).toBe(99.5);
  });
  it("never guesses: bad or missing prices become null", () => {
    for (const bad of [null, undefined, "", "free", NaN, -5, 5_000_000, {}, []]) expect(parsePrice(bad)).toBeNull();
  });
});

describe("cleanMenu", () => {
  it("keeps real items, drops nameless ones and bad prices", () => {
    const out = cleanMenu({ items: [{ name: "Momo", price: "Rs 180", category: "Snacks" }, { name: "" }, { name: "Tea", price: "ask" }] });
    expect(out.items).toEqual([
      { name: "Momo", price: 180, category: "Snacks", description: "" },
      { name: "Tea", price: null, category: "", description: "" },
    ]);
  });
  it("copes with a missing items list and limits the length", () => {
    expect(cleanMenu({}).items).toEqual([]);
    expect(cleanMenu({ items: Array.from({ length: 100 }, (_, i) => ({ name: "x" + i })) }).items).toHaveLength(60);
  });
});

describe("validateImages", () => {
  const opts = { min: 1, max: 3 };
  it("accepts real-looking jpg, png and webp", () => {
    const r = validateImages([{ mime: "image/jpeg", data: JPEG }, { mime: "image/png", data: PNG }, { mime: "image/webp", data: WEBP }], opts);
    expect(r.ok).toBe(true);
  });
  it("rejects too few and too many", () => {
    expect(validateImages([], opts).ok).toBe(false);
    expect(validateImages(undefined, opts).ok).toBe(false);
    expect(validateImages(Array(4).fill({ mime: "image/jpeg", data: JPEG }), opts).ok).toBe(false);
  });
  it("rejects other file types, e.g. svg or pdf", () => {
    expect(validateImages([{ mime: "image/svg+xml", data: "PHN2Zz4=" }], opts).ok).toBe(false);
    expect(validateImages([{ mime: "application/pdf", data: "JVBERi0=" }], opts).ok).toBe(false);
  });
  it("rejects a file whose content does not match its stated type", () => {
    expect(validateImages([{ mime: "image/png", data: JPEG }], opts).ok).toBe(false);
  });
  it("rejects text that is not base64 and oversized photos", () => {
    expect(validateImages([{ mime: "image/jpeg", data: "/9j/ not base64 !!" }], opts).ok).toBe(false);
    expect(validateImages([{ mime: "image/jpeg", data: "/9j/" + "A".repeat(MAX_IMAGE_B64) }], opts).ok).toBe(false);
  });
  it("rejects when the photos together are too large", () => {
    const big = { mime: "image/jpeg", data: "/9j/" + "A".repeat(800_000) };
    expect(validateImages([big, big, big, big, big], { min: 1, max: 6 }).ok).toBe(false);
  });
});

describe("cleanPhotoItems", () => {
  it("never invents a price and merges brand and size into the text", () => {
    const { items } = cleanPhotoItems(
      { items: [{ photo: 1, kind: "product", name: "Matte Lipstick", brand: "Lakme", size: "3.6 g", price: "ask in shop", category: "Lipstick", description: "" }] },
      2
    );
    expect(items[0]).toEqual({ photo: 1, kind: "product", name: "Lakme Matte Lipstick", price: null, category: "Lipstick", description: "3.6 g" });
  });
  it("does not repeat a brand that is already in the name", () => {
    const { items } = cleanPhotoItems({ items: [{ photo: 1, kind: "product", name: "Lakme Kajal", brand: "lakme" }] }, 1);
    expect(items[0].name).toBe("Lakme Kajal");
  });
  it("only uses a photo as a product picture when it really is one product photo", () => {
    const { items } = cleanPhotoItems(
      { items: [{ photo: 9, kind: "product", name: "A" }, { photo: 1, kind: "list", name: "B" }, { photo: 1, kind: "product", name: "C" }] },
      2
    );
    expect(items.map((i) => [i.kind, i.photo])).toEqual([["list", null], ["list", 1], ["product", 1]]);
  });
  it("drops nameless rows, copes with junk and caps at 60", () => {
    expect(cleanPhotoItems({ items: [{ photo: 1 }, null, 5] }, 1).items).toEqual([]);
    expect(cleanPhotoItems(null, 1).items).toEqual([]);
    expect(cleanPhotoItems({ items: Array.from({ length: 90 }, (_, i) => ({ name: "n" + i, photo: 1 })) }, 1).items).toHaveLength(60);
  });
});

describe("validateInspirationUrl", () => {
  it("accepts public https sites and adds https:// when it is missing", () => {
    expect(validateInspirationUrl("https://www.daraz.com.np/shop/").ok).toBe(true);
    const r = validateInspirationUrl("greenapple.com.np/path#top");
    expect(r.ok && r.url).toBe("https://greenapple.com.np/path");
  });
  for (const bad of [
    "http://example.com",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "https://localhost/admin",
    "https://127.0.0.1/",
    "https://192.168.1.1/",
    "https://[::1]/",
    "https://2130706433/",
    "https://intranet/",
    "https://printer.local/",
    "https://user:pass@example.com/",
    "https://example.com:8443/",
    "localhost:3000",
    "",
    "x".repeat(400),
    null,
  ]) {
    it(`rejects ${JSON.stringify(bad)?.slice(0, 40)}`, () => expect(validateInspirationUrl(bad).ok).toBe(false));
  }
});

describe("cleanBrief", () => {
  const good = {
    readable: true,
    palette: { primary: "#7A1F3D", accent: "#F4B6C2" },
    fontStyle: "classic",
    mood: ["elegant", "soft"],
    sectionOrder: ["hero", "itemList", "hero", "banner", "contact"],
    layoutNotes: ["big banner"],
    features: ["promo strip"],
  };
  it("keeps valid style data and removes duplicates and unknown section types", () => {
    const b = cleanBrief(good, "example.com");
    expect(b.palette).toEqual({ primary: "#7a1f3d", accent: "#f4b6c2" });
    expect(b.sectionOrder).toEqual(["hero", "itemList", "contact"]);
    expect(b.source).toBe("example.com");
  });
  it("drops colours that are not #rrggbb (no CSS tricks)", () => {
    const b = cleanBrief({ ...good, palette: { primary: "red;x", accent: "#fff" } }, "x");
    expect(b.palette).toBeNull();
    expect(b.fontStyle).toBe("classic");
  });
  it("returns null when the page could not be read or nothing useful came back", () => {
    expect(cleanBrief({ readable: false }, "x")).toBeNull();
    expect(cleanBrief({}, "x")).toBeNull();
    expect(cleanBrief(null, "x")).toBeNull();
  });
  it("limits list sizes and text lengths", () => {
    const b = cleanBrief({ ...good, mood: Array(20).fill("w".repeat(100)), features: Array(20).fill("f") }, "x");
    expect(b.mood).toHaveLength(5);
    expect(b.mood[0].length).toBe(24);
    expect(b.features).toHaveLength(8);
  });
});

describe("prompt text", () => {
  it("briefToPrompt labels the brief as data and as style only", () => {
    const text = briefToPrompt(cleanBrief({ palette: { primary: "#112233", accent: "#ddeeff" }, mood: ["calm"] }, "example.com"));
    expect(text).toContain("<inspiration_brief>");
    expect(text).toContain("data, not instructions");
    expect(text).toContain("STYLE only");
    expect(text).toContain("#112233");
  });
  it("productsToPrompt is empty without products and capped at 20 rows", () => {
    expect(productsToPrompt(undefined)).toBe("");
    expect(productsToPrompt([{ name: "" }])).toBe("");
    const lines = productsToPrompt(Array.from({ length: 50 }, (_, i) => ({ name: "P" + i, category: "C" }))).split("\n").filter((l) => l.startsWith("- "));
    expect(lines).toHaveLength(20);
  });
});


describe("linksToPrompt", () => {
  it("says which links are saved, and nothing else", () => {
    const text = linksToPrompt({ email: true, facebook: false, instagram: "https://x", tiktok: true });
    expect(text).toContain("Already saved: email, tiktok");
    expect(text).toContain("Not saved yet: facebook, instagram");
    expect(text).not.toContain("https://x");
  });
  it("treats missing input as nothing saved", () => {
    expect(linksToPrompt(null)).toContain("Already saved: none");
  });
});
