import { describe, it, expect } from "vitest";
import { industryFromType, industryInfo, BUSINESS_TYPES } from "./industries.js";
import { validateSite } from "./schema.js";
import { sampleRestaurant } from "./sampleRestaurant.js";
import { buildSiteFromProfile } from "./buildSiteFromProfile.js";
import { assemble } from "./assembleSite.js";
import { auditSite } from "./designPolish.js";

// All businesses and people below are made up for tests.
const school = { name: "Test Valley School", business_type: "school", description: "", location: "Butwal", phone: "9800000000" };
const consult = { name: "Test Abroad Consultancy", business_type: "education consultancy", description: "", location: "Kathmandu", phone: "9800000001" };
const cafe = { name: "Test Cafe", business_type: "cafe", description: "", location: "Pokhara", phone: "9800000002" };

const withSections = (sections, extra = {}) => validateSite({ ...structuredClone(sampleRestaurant), ...extra, sections });

describe("industryFromType", () => {
  it.each([
    ["school", "school"],
    ["college", "school"],
    ["coaching / tuition", "school"],
    ["education", "school"],
    ["education consultancy", "consultancy"],
    ["professional services", "consultancy"],
    ["restaurant", "food"],
    ["cafe", "food"],
    ["beauty salon", "store"],
    ["ecommerce", "store"],
    ["portfolio", "general"],
    ["", "general"],
    [null, "general"],
  ])("%s -> %s", (type, expected) => {
    expect(industryFromType(type)).toBe(expected);
  });

  it("knows every business type offered in the profile", () => {
    for (const t of BUSINESS_TYPES) expect(industryInfo(industryFromType(t))).toBeTruthy();
  });

  it("never shows a cart for schools and consultancies", () => {
    expect(industryInfo("school").ordering).toBe(false);
    expect(industryInfo("consultancy").ordering).toBe(false);
    expect(industryInfo("food").ordering).toBe(true);
  });
});

describe("schema: Industry-pack sections", () => {
  it("gives older websites the restaurant/shop behaviour", () => {
    const r = validateSite(structuredClone(sampleRestaurant));
    expect(r.ok && r.data.industry).toBe("food");
  });

  it("accepts every new section type", () => {
    const r = withSections(
      [
        { type: "hero", heading: "Hi" },
        { type: "services", heading: "Services", items: [{ title: "IELTS class", price: "Rs. 12,000" }] },
        { type: "steps", heading: "How it works", items: [{ title: "Enquire" }, { title: "Visit" }] },
        { type: "team", heading: "Teachers", members: [{ name: "Test Teacher", role: "Maths" }] },
        { type: "testimonials", heading: "Reviews", items: [{ quote: "Very helpful.", name: "Test Parent" }] },
        { type: "faq", heading: "FAQ", items: [{ question: "Is there a bus?", answer: "Yes." }] },
        { type: "stats", items: [{ value: "500+", label: "Students" }] },
        { type: "notices", heading: "Notices", items: [{ date: "1 Baisakh", title: "Admission open" }] },
        { type: "cta", heading: "Ready?", buttonText: "Apply" },
        { type: "enquiry", heading: "Admission enquiry", kind: "admission", subjectOptions: ["Grade 1"] },
      ],
      { industry: "school" }
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.sections.find((s) => s.type === "cta").buttonLink).toBe("#enquire");
      expect(r.data.sections.find((s) => s.type === "enquiry").askPreferredTime).toBe(false);
    }
  });

  it("refuses a dangerous call-to-action link", () => {
    const r = withSections([{ type: "cta", heading: "Go", buttonText: "Click", buttonLink: "javascript:alert(1)" }]);
    expect(r.ok).toBe(false);
  });

  it("refuses an unknown form kind and team photos from other websites", () => {
    expect(withSections([{ type: "enquiry", heading: "Form", kind: "order" }]).ok).toBe(false);
    expect(withSections([{ type: "team", heading: "T", members: [{ name: "X", photoUrl: "http://x.test/a.jpg" }] }]).ok).toBe(false);
  });

  it("refuses an unknown industry", () => {
    expect(withSections([{ type: "hero", heading: "Hi" }], { industry: "casino" }).ok).toBe(false);
  });
});

describe("first website from the profile", () => {
  it("gives a school an admission process, a form, and a button that opens it", () => {
    const r = buildSiteFromProfile(school);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.industry).toBe("school");
    const hero = r.data.sections.find((s) => s.type === "hero");
    expect(hero.buttonLink).toBe("#enquire");
    expect(r.data.sections.find((s) => s.type === "enquiry").kind).toBe("admission");
    expect(r.data.sections.some((s) => s.type === "steps")).toBe(true);
  });

  it("keeps a cafe on WhatsApp ordering with no form", () => {
    const r = buildSiteFromProfile(cafe);
    expect(r.ok && /** @type {any} */ (r.data.sections[0]).buttonLink).toMatch(/^https:\/\/wa\.me\//);
    expect(r.ok && r.data.sections.some((s) => s.type === "enquiry")).toBe(false);
  });
});

describe("assemble (AI answer -> website)", () => {
  const aiAnswer = {
    hero: { heading: "Study abroad with a clear plan" },
    services: {
      heading: "Services",
      items: [{ title: "Australia student visa", price: "" }, { title: "" }, { title: "IELTS class", price: "Rs. 12,000" }],
    },
    steps: { items: [{ title: "Free counselling" }, { title: "Apply" }, { title: "Visa" }] },
    faq: { items: [{ question: "Do you teach IELTS?", answer: "Yes, morning and evening." }, { question: "No answer", answer: "" }] },
  };

  it("builds a consultancy site with services, steps, FAQ and a consultation form", () => {
    const r = validateSite(assemble(aiAnswer, consult, null));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.industry).toBe("consultancy");
    expect(/** @type {any} */ (r.data.sections[0]).buttonLink).toBe("#enquire");
    const services = r.data.sections.find((s) => s.type === "services");
    expect(services.items.map((i) => i.title)).toEqual(["Australia student visa", "IELTS class"]);
    expect(r.data.sections.find((s) => s.type === "faq").items).toHaveLength(1);
    expect(r.data.sections.find((s) => s.type === "enquiry").kind).toBe("consultation");
    expect(r.data.sections.at(-1).type).toBe("contact");
  });

  it("keeps what the owner wrote (reviews, team, their own form) when the AI rebuilds", () => {
    const existing = {
      industry: "consultancy",
      sections: [
        { type: "testimonials", heading: "Reviews", items: [{ quote: "Real words.", name: "Test Client", role: "" }] },
        { type: "team", heading: "Experts", members: [{ name: "Test Expert", role: "Counsellor", bio: "", photoUrl: "" }] },
        { type: "enquiry", heading: "My own form", note: "", kind: "consultation", subjectOptions: ["Japan"], askPreferredTime: false },
      ],
    };
    const r = validateSite(assemble(aiAnswer, consult, existing));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.sections.find((s) => s.type === "testimonials").items[0].name).toBe("Test Client");
    expect(r.data.sections.find((s) => s.type === "team").members[0].name).toBe("Test Expert");
    const forms = r.data.sections.filter((s) => s.type === "enquiry");
    expect(forms).toHaveLength(1);
    expect(forms[0].heading).toBe("My own form");
  });

  it("ignores reviews and numbers if the AI tries to write them", () => {
    const r = validateSite(
      assemble({ ...aiAnswer, testimonials: { items: [{ quote: "Made up", name: "Fake" }] }, stats: { items: [{ value: "99%", label: "visa success" }] } }, consult, null)
    );
    expect(r.ok && r.data.sections.some((s) => s.type === "testimonials" || s.type === "stats")).toBe(false);
  });

  it("does not add a form to a cafe", () => {
    const r = validateSite(assemble({}, cafe, null));
    expect(r.ok && r.data.sections.some((s) => s.type === "enquiry")).toBe(false);
  });
});

describe("design checks for schools and consultancies", () => {
  it("flags a banner button that points to a missing form", () => {
    const r = withSections([{ type: "hero", heading: "Hi", buttonText: "Apply", buttonLink: "#enquire" }], { industry: "school" });
    expect(r.ok && auditSite(r.data).some((i) => i.id === "dead-form-button")).toBe(true);
  });

  it("suggests real reviews, the team and FAQ only for schools and consultancies", () => {
    const s = withSections([{ type: "hero", heading: "Hi" }], { industry: "school" });
    const f = withSections([{ type: "hero", heading: "Hi" }], { industry: "food" });
    const ids = (r) => (r.ok ? auditSite(r.data).map((i) => i.id) : []);
    expect(ids(s)).toEqual(expect.arrayContaining(["no-reviews", "no-team", "no-faq"]));
    expect(ids(f)).not.toContain("no-reviews");
  });
});
