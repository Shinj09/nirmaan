import { validateSite } from "./schema.js";

const THEMES = {
  restaurant: { primaryColor: "#9a3412", accentColor: "#f59e0b", fontStyle: "friendly" },
  cafe: { primaryColor: "#78350f", accentColor: "#fbbf24", fontStyle: "friendly" },
  hotel: { primaryColor: "#1e3a5f", accentColor: "#d4a017", fontStyle: "classic" },
  "travel agency": { primaryColor: "#0f766e", accentColor: "#fbbf24", fontStyle: "modern" },
  "beauty salon": { primaryColor: "#9d174d", accentColor: "#f9a8d4", fontStyle: "friendly" },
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

// Builds a first website from the business profile. No AI yet: simple rules.
export function buildSiteFromProfile(business) {
  const name = clean(business.name, 80) || "My Business";
  const location = clean(business.location, 200);
  const phone = clean(business.phone, 30);
  const wa = whatsappNumber(phone);
  const theme = THEMES[business.business_type] || THEMES.default;

  const config = {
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
        buttonText: wa ? "Order on WhatsApp" : "Contact us",
        buttonLink: wa ? "https://wa.me/" + wa : "#contact",
      },
      {
        type: "about",
        heading: "About Us",
        body: clean(business.description, 2000) || "Welcome to " + name + ".",
      },
      {
        type: "contact",
        heading: "Visit Us",
        note: "",
      },
    ],
  };

  return validateSite(config); // { ok: true, data } or { ok: false, errors }
}