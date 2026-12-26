import { describe, expect, it } from "vitest";
import { applyLinks, describeChanges, findLinks, placePhotos, siteSummary } from "./chatBuild.js";
import { validateSite } from "./schema.js";

// FAKE demo website used only in these tests.
const base = () => {
  const r = validateSite({
    brand: { name: "Demo School" },
    theme: { primaryColor: "#1e3a5f", accentColor: "#f4b400", fontStyle: "modern" },
    seo: { title: "Demo School", description: "" },
    contact: { phone: "9800000000" },
    sections: [
      { type: "hero", heading: "Welcome" },
      { type: "about", heading: "About us", body: "Demo text." },
      { type: "contact", heading: "Visit us" },
    ],
  });
  if (!r.ok) throw new Error(r.errors.join(", "));
  return r.data;
};
const STORE = "https://demo.supabase.co/storage/v1/object/public/business-media/b1/";

describe("findLinks", () => {
  it("finds pasted links, typed handles and an email", () => {
    const out = findLinks("our fb is facebook.com/demoschool, insta @demo.school and tiktok: @demoschool. Mail office@demo.example");
    expect(out).toEqual({
      facebook: "https://facebook.com/demoschool",
      instagram: "https://www.instagram.com/demo.school",
      tiktok: "https://www.tiktok.com/@demoschool",
      email: "office@demo.example",
    });
  });

  it("ignores links to other sites and lone @names", () => {
    expect(findLinks("see https://evil.example/facebook.com/x and say hi to @someone")).toEqual({});
  });
});

describe("placePhotos", () => {
  const photos = [
    { id: "photo1", url: STORE + "a.webp" },
    { id: "photo2", url: STORE + "b.webp" },
    { id: "photo3", url: STORE + "c.webp" },
  ];

  it("puts photos where the AI suggests", () => {
    const site = placePhotos(base(), { hero: "photo1", about: "photo2", gallery: [{ id: "photo3", caption: "Science lab" }] }, photos);
    expect(site.sections.find((s) => s.type === "hero").imageUrl).toBe(STORE + "a.webp");
    expect(site.sections.find((s) => s.type === "about").imageUrl).toBe(STORE + "b.webp");
    const gallery = site.sections.find((s) => s.type === "gallery");
    expect(gallery.images).toEqual([{ url: STORE + "c.webp", caption: "Science lab" }]);
    expect(site.sections.at(-1).type).toBe("contact"); // the gallery goes before contact
    expect(validateSite(site).ok).toBe(true);
  });

  it("never loses a photo: the ones the AI did not place go to the gallery", () => {
    const site = placePhotos(base(), {}, photos);
    expect(site.sections.find((s) => s.type === "gallery").images).toHaveLength(3);
  });

  it("ignores ids and links the AI made up", () => {
    const site = placePhotos(base(), { hero: "https://evil.example/x.jpg", about: "photo9", gallery: [{ id: "photo1" }, { id: "photo1" }] }, photos);
    expect(site.sections.find((s) => s.type === "hero").imageUrl).toBe("");
    const urls = site.sections.find((s) => s.type === "gallery").images.map((i) => i.url);
    expect(urls).toEqual([STORE + "a.webp", STORE + "b.webp", STORE + "c.webp"]);
  });
});

describe("describeChanges (the reply after a build)", () => {
  it("says nothing changed when nothing changed, even if the AI claims otherwise", () => {
    expect(describeChanges(base(), base())).toEqual([]);
  });

  it("lists photos, colours and links that really changed", () => {
    const after = placePhotos(applyLinks(base(), { facebook: "https://facebook.com/demoschool" }), {}, [{ id: "photo1", url: STORE + "a.webp" }]);
    after.theme = { ...after.theme, primaryColor: "#000000" };
    expect(describeChanges(base(), after)).toEqual(["Added photo gallery", "New colours", "Added Facebook link"]);
  });

  it("calls the first build a first version", () => {
    expect(describeChanges(null, base())[0]).toBe("First version ready, with 3 sections");
  });

  it("writes Nepali when asked", () => {
    const after = { ...base(), theme: { ...base().theme, accentColor: "#ffffff" } };
    expect(describeChanges(base(), after, "ne")).toEqual(["रङ परिवर्तन भयो"]);
  });
});

describe("siteSummary", () => {
  it("tells the AI only types and counts", () => {
    const site = placePhotos(base(), { about: "photo1" }, [{ id: "photo1", url: STORE + "a.webp" }]);
    expect(siteSummary(site)).toMatchObject({ sections: ["hero", "about", "contact"], pages: [], galleryPhotos: 0, heroPhoto: false, aboutPhoto: true });
  });
});

describe("about section photo", () => {
  it("accepts an https photo and refuses anything else", () => {
    /** @type {any} */
    const site = base();
    site.sections[1] = { ...site.sections[1], imageUrl: "javascript:alert(1)" };
    expect(validateSite(site).ok).toBe(false);
  });
});
