// Turns the AI builder's answer into a full website config.
// The AI only supplies text, colours, a look and any links the owner typed in the chat.
// Phone and address come from the business profile; photos, gallery, menu list and links the
// owner already saved are carried over from the current website. Everything is cut to size here
// and checked again by validateSite() afterwards.
import { normalizeSocial, SOCIAL_SITES } from "./social.js";
import { themeFromPreset } from "./siteThemes.js";
import { cleanLayout } from "./siteLayout.js";
import { applyPlan, cleanPlan, defaultPlan, keepPages } from "./sitePages.js";
import { promises, switchedOff } from "../platform/sitePromises.js";
import { industryFromType, industryInfo, INDUSTRY_IDS } from "./industries.js";

const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const hex = (v, d) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

export function whatsappNumber(phone) {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("9")) return "977" + d;
  if (d.startsWith("977") && d.length === 13) return d;
  return "";
}

function cleanHighlights(h) {
  const items = (Array.isArray(h?.items) ? h.items : [])
    .map((i) => ({ title: clip(i?.title, 60), text: clip(i?.text, 200) }))
    .filter((i) => i.title)
    .slice(0, 6);
  if (items.length === 0) return null;
  return { type: "highlights", heading: clip(h.heading, 120) || "Why choose us", items };
}

function cleanHours(h) {
  const rows = (Array.isArray(h?.rows) ? h.rows : [])
    .map((r) => ({ day: clip(r?.day, 30), time: clip(r?.time, 40) }))
    .filter((r) => r.day)
    .slice(0, 7);
  if (rows.length === 0) return null;
  return { type: "hours", heading: clip(h.heading, 120) || "Opening hours", rows };
}

// A list of { a, b, c } objects from the AI, each field cut to size; rows without `need` are dropped.
function cleanItems(list, shape, need, max) {
  return (Array.isArray(list) ? list : [])
    .map((it) => Object.fromEntries(Object.entries(shape).map(([k, n]) => [k, clip(it?.[k], n)])))
    .filter((it) => need.every((k) => it[k]))
    .slice(0, max);
}

function cleanServices(v) {
  const items = cleanItems(v?.items, { title: 100, description: 300, price: 40 }, ["title"], 12);
  if (!items.length) return null;
  return { type: "services", heading: clip(v.heading, 120) || "Our services", intro: clip(v.intro, 300), items };
}

function cleanSteps(v) {
  const items = cleanItems(v?.items, { title: 80, text: 240 }, ["title"], 6);
  if (items.length < 2) return null;
  return { type: "steps", heading: clip(v.heading, 120) || "How it works", items };
}

function cleanFaq(v) {
  const items = cleanItems(v?.items, { question: 160, answer: 800 }, ["question", "answer"], 15);
  if (!items.length) return null;
  return { type: "faq", heading: clip(v.heading, 120) || "Frequently asked questions", items };
}

// Which kind of website this is. The business profile decides; a website that was set by hand
// in the editor keeps its choice when the profile only says "other".
function pickIndustry(business, existing) {
  const fromProfile = industryFromType(business.business_type);
  if (fromProfile === "general" && INDUSTRY_IDS.includes(existing?.industry)) return existing.industry;
  return fromProfile;
}

// A link the AI passes on is kept only if it is a real link to that site; otherwise the saved one stays.
function cleanLinks(s, existing) {
  const out = {};
  for (const kind of Object.keys(SOCIAL_SITES)) {
    out[kind] = normalizeSocial(kind, s.social?.[kind]) || clip(existing?.contact?.[kind], 200);
  }
  const email = clip(s.email, 100);
  out.email = EMAIL.test(email) ? email : clip(existing?.contact?.email, 100);
  return out;
}

/**
 * site: the AI's answer. business: the profile row. existing: the saved website or null.
 * preset: a theme id the owner picked in the builder; it wins over the AI's colours.
 * firstBuild: the first website of a chat gets the usual pages for the business when the AI planned none.
 * hasProducts: the business has items on its products page.
 */
export function assemble(site, business, existing, preset = "", { firstBuild = false, hasProducts = false } = {}) {
  const s = site && typeof site === "object" ? site : {};
  const wa = whatsappNumber(business.phone);
  const name = clip(business.name, 80) || "My Business";
  const old = Array.isArray(existing?.sections) ? existing.sections : [];
  const oldHero = old.find((x) => x.type === "hero");
  const oldAbout = old.find((x) => x.type === "about");
  const keep = (type) => old.filter((x) => x.type === type).slice(0, 5);
  const industry = pickIndustry(business, existing);
  const info = industryInfo(industry);
  // Schools and consultancies send visitors to the enquiry form; shops and restaurants to WhatsApp.
  const toForm = !info.ordering;
  const buttonLink = toForm ? "#enquire" : wa ? "https://wa.me/" + wa : "#contact";

  const off = switchedOff(business);
  const orders = !off.includes("commerce.orders");
  // On a first website the AI's own idea of a button must not promise a switched-off part. Later the owner may want those words.
  const aiButton = clip(s.hero?.buttonText, 40);
  const buttonText = firstBuild && promises(aiButton, off) ? "" : aiButton;

  /** @type {any[]} */
  const sections = [
    {
      type: "hero",
      heading: clip(s.hero?.heading, 120) || "Welcome to " + name,
      subheading: clip(s.hero?.subheading, 300),
      buttonText: buttonText || (toForm ? info.mainAction : wa ? (orders ? "Order on WhatsApp" : "Message us on WhatsApp") : "Contact us"),
      buttonLink,
      imageUrl: oldHero?.imageUrl || "",
    },
    // Offers, numbers, people, reviews and notices are only ever written by the owner, never by the AI.
    ...keep("promoBanner"),
    ...keep("stats"),
    {
      type: "about",
      heading: clip(s.about?.heading, 120) || "About Us",
      body: clip(s.about?.body, 2000) || clip(business.description, 2000) || "Welcome to " + name + ".",
      imageUrl: oldAbout?.imageUrl || "",
    },
  ];
  const services = cleanServices(s.services);
  if (services) sections.push(services);
  else sections.push(...keep("services"));
  const highlights = cleanHighlights(s.highlights);
  if (highlights) sections.push(highlights);
  else sections.push(...keep("highlights"));

  if (Array.isArray(s.extraSections)) {
    for (const e of s.extraSections.slice(0, 2)) {
      const heading = clip(e?.heading, 120);
      const body = clip(e?.body, 2000);
      if (heading && body) sections.push({ type: "about", heading, body });
    }
  }
  const steps = cleanSteps(s.steps);
  if (steps) sections.push(steps);
  else sections.push(...keep("steps"));
  // The owner's shop sections stay where the items are: their items come from the products page, not from the AI.
  sections.push(...keep("categoryTiles"), ...keep("productGrid"));
  sections.push(...keep("team"), ...keep("testimonials"), ...keep("gallery"), ...keep("itemList"), ...keep("notices"));
  const hours = cleanHours(s.hours);
  if (hours) sections.push(hours);
  else sections.push(...keep("hours"));
  const faq = cleanFaq(s.faq);
  if (faq) sections.push(faq);
  else sections.push(...keep("faq"));
  sections.push(...keep("cta"));

  // The form is kept as the owner set it up; schools and consultancies always get one.
  const forms = keep("enquiry");
  if (forms.length) sections.push(...forms);
  else if (toForm) {
    sections.push({
      type: "enquiry",
      heading: info.enquiryKind === "admission" ? "Admission enquiry" : "Book a consultation",
      note: "Leave your details and we will call you back.",
      kind: info.enquiryKind,
      subjectOptions: [],
      askPreferredTime: true,
    });
  }

  const body = sections.slice(0, 36);
  body.push({ type: "contact", heading: "Visit Us", note: clip(s.contactNote, 300) });

  const fontOk = ["modern", "classic", "friendly"].includes(s.theme?.fontStyle);
  const shapeOk = ["pill", "rounded", "square"].includes(s.theme?.buttonStyle);
  // What the AI leaves out stays as it is on the website now.
  const now = existing?.theme || {};
  const theme = {
    primaryColor: hex(s.theme?.primaryColor, hex(now.primaryColor, "#0f3b37")),
    accentColor: hex(s.theme?.accentColor, hex(now.accentColor, "#dcae4a")),
    fontStyle: fontOk ? s.theme.fontStyle : now.fontStyle || "friendly",
    buttonStyle: shapeOk ? s.theme.buttonStyle : now.buttonStyle || "pill",
    buttonColor: now.buttonColor || "accent",
    preset: "",
    ...cleanLayout(now),
    // A look the owner picked: applied once. After that their own changes to it stay.
    ...(preset && existing?.theme?.preset === preset ? existing.theme : themeFromPreset(preset) || {}),
    ...(preset && existing?.theme?.preset !== preset ? {} : cleanLayout(s.theme)),
  };
  const links = cleanLinks(s, existing);

  const built = {
    industry,
    brand: { name, logoUrl: existing?.brand?.logoUrl || "", tagline: clip(s.tagline, 160) },
    theme,
    seo: { title: clip(s.seo?.title, 70) || name, description: clip(s.seo?.description, 160) },
    contact: {
      phone: clip(business.phone, 30),
      whatsapp: wa,
      email: links.email,
      address: clip(business.location, 200),
      mapUrl: existing?.contact?.mapUrl || "",
      facebook: links.facebook,
      instagram: links.instagram,
      tiktok: links.tiktok,
    },
    sections: body,
  };

  const plan = cleanPlan(s.pages);
  if (!plan && existing?.pages?.length) return keepPages(built, existing);
  if (!plan && !firstBuild) return built;
  const itemList = info.ordering || hasProducts ? { type: "productGrid", heading: info.itemsHeading, intro: "", search: true, filters: true } : null;
  return applyPlan(built, plan || defaultPlan(industry), itemList);
}
