import { z } from "zod";
import { isMapUrl } from "./mapLink.js";
import { isSocialUrl } from "./social.js";
import { ENQUIRY_KINDS, INDUSTRY_IDS } from "./industries.js";
import { LAYOUT_DEFAULTS, LAYOUT_IDS } from "./siteLayout.js";
import { HOME, MAX_PAGES, PAGE_SLUG, RESERVED_SLUGS, pageOf } from "./sitePages.js";

// Links must start with one of these. This blocks dangerous links like "javascript:...".
const safeLink = z.string().regex(/^(#|\/|https:\/\/|tel:|mailto:)/, "Unsafe or invalid link");
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #b45309");
// Social links must point to the real site (empty means "none"). See social.js.
const social = (kind) =>
  z.string().max(200).default("").refine((v) => v === "" || isSocialUrl(kind, v), "Not a valid " + kind + " link");
// Image links must be https (an empty value means "no image").
const imageUrl = z.string().max(500).regex(/^(https:\/\/.+)?$/, "Image must be an https link");

const hero = z.object({
  type: z.literal("hero"),
  heading: z.string().min(1).max(120),
  subheading: z.string().max(300).default(""),
  buttonText: z.string().max(40).default(""),
  buttonLink: safeLink.default("#contact"),
  imageUrl: imageUrl.default(""),
});

const about = z.object({
  type: z.literal("about"),
  heading: z.string().min(1).max(120),
  body: z.string().max(2000),
  imageUrl: imageUrl.default(""),
});

const itemList = z.object({
  type: z.literal("itemList"),
  heading: z.string().min(1).max(120),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(100),
        description: z.string().max(300).default(""),
        price: z.string().max(40).default(""),
      })
    )
    .max(50),
});

const highlights = z.object({
  type: z.literal("highlights"),
  heading: z.string().min(1).max(120),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(60),
        text: z.string().max(200).default(""),
      })
    )
    .max(6),
});

const gallery = z.object({
  type: z.literal("gallery"),
  heading: z.string().min(1).max(120),
  images: z
    .array(
      z.object({
        url: imageUrl.min(1, "Photo link is missing"),
        caption: z.string().max(100).default(""),
      })
    )
    .max(12),
});

const hours = z.object({
  type: z.literal("hours"),
  heading: z.string().min(1).max(120),
  rows: z
    .array(
      z.object({
        day: z.string().min(1).max(30),
        time: z.string().max(40).default(""),
      })
    )
    .max(7),
});

const contact = z.object({
  type: z.literal("contact"),
  heading: z.string().min(1).max(120),
  note: z.string().max(300).default(""),
});

// ---------- Sections added for schools, consultancies and every business (Industry packs) ----------
const text = (max) => z.string().max(max).default("");
const heading = z.string().min(1).max(120);

// Services or programmes, each with an optional price ("From Rs. 5,000", "Rs. 2,500 / month").
const services = z.object({
  type: z.literal("services"),
  heading,
  intro: text(300),
  items: z
    .array(z.object({ title: z.string().min(1).max(100), description: text(300), price: text(40) }))
    .max(12),
});

// Numbered steps: "How we work", "Admission process".
const steps = z.object({
  type: z.literal("steps"),
  heading,
  items: z.array(z.object({ title: z.string().min(1).max(80), text: text(240) })).max(6),
});

// Teachers, experts or staff.
const team = z.object({
  type: z.literal("team"),
  heading,
  members: z
    .array(z.object({ name: z.string().min(1).max(80), role: text(80), bio: text(240), photoUrl: imageUrl.default("") }))
    .max(24),
});

const testimonials = z.object({
  type: z.literal("testimonials"),
  heading,
  items: z.array(z.object({ quote: z.string().min(1).max(400), name: z.string().min(1).max(80), role: text(80) })).max(9),
});

const faq = z.object({
  type: z.literal("faq"),
  heading,
  items: z.array(z.object({ question: z.string().min(1).max(160), answer: z.string().min(1).max(800) })).max(15),
});

// Key numbers: "1,200 students", "15 years".
const stats = z.object({
  type: z.literal("stats"),
  heading: text(120),
  items: z.array(z.object({ value: z.string().min(1).max(20), label: z.string().min(1).max(60) })).max(4),
});

// Notices and events (school notice board, upcoming seminars).
const notices = z.object({
  type: z.literal("notices"),
  heading,
  items: z.array(z.object({ date: text(30), title: z.string().min(1).max(120), text: text(400) })).max(10),
});

// A strong band with one button, placed between sections.
const cta = z.object({
  type: z.literal("cta"),
  heading,
  text: text(240),
  buttonText: text(40),
  buttonLink: safeLink.default("#enquire"),
});

// The enquiry / admission / consultation form. Messages go to the Enquiries inbox.
const enquiry = z.object({
  type: z.literal("enquiry"),
  heading,
  note: text(300),
  kind: z.enum(ENQUIRY_KINDS).default("enquiry"),
  subjectOptions: z.array(z.string().min(1).max(60)).max(12).default([]),
  askPreferredTime: z.boolean().default(false),
});

// ---------- Shop sections (shop upgrade) ----------
// The items themselves come from the products table: these sections hold only their own words.

// The item list with a search box and category buttons. A website that has one draws its items here,
// not before the contact section. Only the first one is drawn.
const productGrid = z.object({
  type: z.literal("productGrid"),
  heading,
  intro: text(300),
  search: z.boolean().default(true),
  filters: z.boolean().default(true),
});

// One tile per category, with the first photo in it. Tapping a tile shows that category's items.
const categoryTiles = z.object({
  type: z.literal("categoryTiles"),
  heading,
});

// An offer band with a photo and one button: "Dashain offer: kurtas from Rs. 1,999".
const promoBanner = z.object({
  type: z.literal("promoBanner"),
  heading,
  text: text(240),
  buttonText: text(40),
  buttonLink: safeLink.default("#menu"),
  imageUrl: imageUrl.default(""),
});

export const SECTION_TYPES = [
  "hero", "about", "itemList", "highlights", "gallery", "hours", "contact",
  "services", "steps", "team", "testimonials", "faq", "stats", "notices", "cta", "enquiry",
  "productGrid", "categoryTiles", "promoBanner",
];

const layoutChoice = (key) => z.enum(LAYOUT_IDS[key]).default(LAYOUT_DEFAULTS[key]);

// The page a section is on. Left out for Home, so one-page websites are stored exactly as before.
const pageSlug = z.string().max(40).regex(PAGE_SLUG, "Use small letters, numbers and dashes");
const onPage = (section) => section.extend({ page: pageSlug.optional() });

export const MAX_SECTIONS = 40;

export const siteSchema = z.object({
  // Added with Industry packs. Older sites were all restaurants and shops, so they keep the cart.
  industry: z.enum(INDUSTRY_IDS).default("food"),
  brand: z.object({
    name: z.string().min(1).max(80),
    logoUrl: imageUrl.default(""),
    tagline: z.string().max(160).default(""),
  }),
  theme: z.object({
    primaryColor: hexColor,
    accentColor: hexColor,
    fontStyle: z.enum(["modern", "classic", "friendly"]),
    // Added in v2. Defaults keep older websites valid and looking the same.
    buttonStyle: z.enum(["pill", "rounded", "square"]).default("pill"),
    buttonColor: z.enum(["accent", "primary"]).default("accent"),
    preset: z.string().max(30).default(""),
    // Design choices (siteLayout.js). The defaults are how websites looked before.
    heroStyle: layoutChoice("heroStyle"),
    headerStyle: layoutChoice("headerStyle"),
    surface: layoutChoice("surface"),
    cardStyle: layoutChoice("cardStyle"),
    corners: layoutChoice("corners"),
    spacing: layoutChoice("spacing"),
    headingStyle: layoutChoice("headingStyle"),
    headingAlign: layoutChoice("headingAlign"),
    productStyle: layoutChoice("productStyle"),
  }),
  seo: z.object({
    title: z.string().max(70),
    description: z.string().max(160),
  }),
  contact: z.object({
    phone: z.string().max(30).default(""),
    whatsapp: z.string().max(30).default(""),
    email: z.string().max(100).default(""),
    address: z.string().max(200).default(""),
    // The exact place on Google Maps (mapLink.js).
    mapUrl: z.string().max(600).refine((v) => v === "" || isMapUrl(v), "Use a Google Maps link").default(""),
    facebook: social("facebook"),
    instagram: social("instagram"),
    tiktok: social("tiktok"),
  }),
  // The pages after Home, in menu order (sitePages.js).
  pages: z.array(z.object({ slug: pageSlug, title: z.string().trim().min(1, "Give the page a name").max(40) })).max(MAX_PAGES - 1).optional(),
  sections: z
    .array(z.discriminatedUnion("type", [
        onPage(hero), onPage(about), onPage(itemList), onPage(highlights), onPage(gallery), onPage(hours), onPage(contact),
        onPage(services), onPage(steps), onPage(team), onPage(testimonials), onPage(faq), onPage(stats), onPage(notices),
        onPage(cta), onPage(enquiry), onPage(productGrid), onPage(categoryTiles), onPage(promoBanner),
      ]))
    .min(1)
    .max(MAX_SECTIONS),
}).superRefine((site, ctx) => {
  const slugs = (site.pages || []).map((p) => p.slug);
  slugs.forEach((slug, i) => {
    if (RESERVED_SLUGS.includes(slug)) ctx.addIssue({ code: "custom", path: ["pages", i, "slug"], message: "This address is used by another part of the website" });
    if (slugs.indexOf(slug) !== i) ctx.addIssue({ code: "custom", path: ["pages", i, "slug"], message: "Two pages have the same address" });
  });
  site.sections.forEach((s, i) => {
    if (pageOf(s) !== HOME && !slugs.includes(pageOf(s))) ctx.addIssue({ code: "custom", path: ["sections", i, "page"], message: "This page does not exist" });
  });
  if (!site.sections.some((s) => pageOf(s) === HOME)) ctx.addIssue({ code: "custom", path: ["sections"], message: "Home needs at least one section" });
});

// Returns { ok: true, data } or { ok: false, errors: [...] }
export function validateSite(input) {
  const result = siteSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const errors = result.error.issues.map((i) => i.path.join(".") + ": " + i.message);
  return { ok: false, errors };
}