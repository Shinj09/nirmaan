import { validateSite } from "./schema.js";
import { switchedOff } from "../platform/sitePromises.js";
import { industryFromType, industryInfo } from "./industries.js";

const THEMES = {
  restaurant: { primaryColor: "#9a3412", accentColor: "#f59e0b", fontStyle: "friendly" },
  cafe: { primaryColor: "#78350f", accentColor: "#fbbf24", fontStyle: "friendly" },
  hotel: { primaryColor: "#1e3a5f", accentColor: "#d4a017", fontStyle: "classic" },
  "travel agency": { primaryColor: "#0f766e", accentColor: "#fbbf24", fontStyle: "modern" },
  "beauty salon": { primaryColor: "#9d174d", accentColor: "#f9a8d4", fontStyle: "friendly" },
  "clothing brand": { primaryColor: "#18181b", accentColor: "#e4e4e7", fontStyle: "modern" },
  boutique: { primaryColor: "#6b1d3a", accentColor: "#f4a7b9", fontStyle: "classic" },
  "real estate": { primaryColor: "#1e293b", accentColor: "#f59e0b", fontStyle: "classic" },
  default: { primaryColor: "#0f172a", accentColor: "#38bdf8", fontStyle: "modern" },
};

const clean = (s, max) => (s || "").trim().slice(0, max);

// Turns a Nepali mobile like 98XXXXXXXX into 97798XXXXXXXX for WhatsApp links.
function whatsappNumber(phone) {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("9")) return "977" + d;
  if (d.startsWith("977") && d.length === 13) return d;
  return "";
}

function starterForForm(industry) {
  const school = industry === "school";
  return [
    {
      type: "steps",
      heading: school ? "How admission works" : "How we work",
      items: school
        ? [
            { title: "Send an enquiry", text: "Fill in the form below or call us." },
            { title: "Visit us", text: "Meet our team and see the school." },
            { title: "Complete admission", text: "We guide you through the documents." },
          ]
        : [
            { title: "Tell us what you need", text: "Fill in the form below or call us." },
            { title: "Get a clear plan", text: "We explain the options and the cost." },
            { title: "We get it done", text: "We keep you updated at every step." },
          ],
    },
    {
      type: "enquiry",
      heading: school ? "Admission enquiry" : "Book a consultation",
      note: "Leave your details and we will call you back.",
      kind: school ? "admission" : "consultation",
      subjectOptions: [],
      askPreferredTime: true,
    },
  ];
}

// Builds a first website from the business profile. No AI yet: simple rules.
export function buildSiteFromProfile(business) {
  const name = clean(business.name, 80) || "My Business";
  const location = clean(business.location, 200);
  const phone = clean(business.phone, 30);
  const wa = whatsappNumber(phone);
  const theme = THEMES[business.business_type] || THEMES.default;
  const industry = industryFromType(business.business_type);
  const info = industryInfo(industry);
  const toForm = !info.ordering;

  const config = {
    industry,
    brand: { name, tagline: clean(location, 160) },
    theme,
    seo: {
      title: clean(location ? name + " | " + location : name, 70),
      description: clean(business.description || "Welcome to " + name, 160),
    },
    contact: {
      phone,
      whatsapp: wa,
      email: "",
      address: location,
    },
    sections: [
      {
        type: "hero",
        heading: clean("Welcome to " + name, 120),
        subheading: location ? "Find us in " + location : "",
        buttonText: toForm ? info.mainAction : wa ? (switchedOff(business).includes("commerce.orders") ? "Message us on WhatsApp" : "Order on WhatsApp") : "Contact us",
        buttonLink: toForm ? "#enquire" : wa ? "https://wa.me/" + wa : "#contact",
      },
      {
        type: "about",
        heading: "About Us",
        body: clean(business.description, 2000) || "Welcome to " + name + ".",
      },
      // Schools and consultancies start with their process and a form. The steps are general on
      // purpose (no entrance tests or fees are assumed); the owner edits them.
      ...(toForm ? starterForForm(industry) : []),
      {
        type: "contact",
        heading: "Visit Us",
        note: "",
      },
    ],
  };

  return validateSite(config); // { ok: true, data } or { ok: false, errors }
}