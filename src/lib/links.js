// Button links in the website editor. Owners pick what the button does (WhatsApp, call, Facebook...)
// and type only the part they know; these helpers turn that into a link and back again.

/** Countries people in Nepal most often have numbers from. Code without the +. */
export const COUNTRIES = [
  { code: "977", name: "Nepal" },
  { code: "91", name: "India" },
  { code: "880", name: "Bangladesh" },
  { code: "975", name: "Bhutan" },
  { code: "94", name: "Sri Lanka" },
  { code: "92", name: "Pakistan" },
  { code: "86", name: "China" },
  { code: "971", name: "UAE" },
  { code: "974", name: "Qatar" },
  { code: "966", name: "Saudi Arabia" },
  { code: "965", name: "Kuwait" },
  { code: "60", name: "Malaysia" },
  { code: "81", name: "Japan" },
  { code: "82", name: "South Korea" },
  { code: "61", name: "Australia" },
  { code: "44", name: "United Kingdom" },
  { code: "1", name: "USA / Canada" },
];

/** What a button can do. `section` kinds jump to a part of the same page. */
export const LINK_KINDS = [
  { id: "contact", label: "Go to the Contact section" },
  { id: "enquire", label: "Go to the Enquiry form" },
  { id: "products", label: "Go to your menu or products" },
  { id: "page", label: "Go to a page of this website" },
  { id: "whatsapp", label: "Chat on WhatsApp" },
  { id: "call", label: "Phone call" },
  { id: "facebook", label: "Facebook page" },
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "email", label: "Send an email" },
  { id: "web", label: "Another website" },
];

const digits = (s) => String(s ?? "").replace(/\D/g, "");

/** Splits full international digits (9779812345678) into a known country code and the rest. */
export function splitNumber(full) {
  const d = digits(full);
  // Longest code first, so 977 wins over 97x look-alikes and 1 is tried last.
  const match = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length).find((c) => d.startsWith(c.code) && d.length > c.code.length + 5);
  return match ? { country: match.code, number: d.slice(match.code.length) } : { country: "977", number: d };
}

/** Local number as typed (with spaces or a leading 0) plus country code, as digits only. */
export function fullNumber(country, number) {
  return country + digits(number).replace(/^0+/, "");
}

/** A phone number is believable if it has 6 to 13 digits after the country code. */
export function numberProblem(number) {
  const n = digits(number).replace(/^0+/, "").length;
  if (n === 0) return "Type the phone number.";
  if (n < 6 || n > 13) return "That number looks too short or too long.";
  return "";
}

const SOCIAL = {
  facebook: { host: /^(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com)$/, base: "https://www.facebook.com/" },
  instagram: { host: /^(?:www\.)?instagram\.com$/, base: "https://www.instagram.com/" },
  tiktok: { host: /^(?:www\.)?tiktok\.com$/, base: "https://www.tiktok.com/@" },
};

/**
 * Reads a saved link back into the picker's fields.
 * @param {string} link
 * @returns {{kind:string, country:string, number:string, value:string}}
 */
export function parseLink(link) {
  const l = String(link ?? "").trim();
  const empty = { country: "977", number: "", value: "" };
  if (l === "" || l === "#contact") return { ...empty, kind: "contact" };
  if (l === "#enquire") return { ...empty, kind: "enquire" };
  if (l === "#menu") return { ...empty, kind: "products" };
  if (l.startsWith("#page/")) return { ...empty, kind: "page", value: l.slice(6) };
  if (l.startsWith("tel:")) return { ...empty, kind: "call", ...splitNumber(l) };
  if (l.startsWith("mailto:")) return { ...empty, kind: "email", value: l.slice(7) };
  try {
    const u = new URL(l);
    if (u.hostname === "wa.me" || u.hostname === "api.whatsapp.com") {
      const n = u.hostname === "wa.me" ? u.pathname : u.searchParams.get("phone") ?? "";
      return { ...empty, kind: "whatsapp", ...splitNumber(n) };
    }
    for (const [kind, s] of Object.entries(SOCIAL)) {
      if (s.host.test(u.hostname)) {
        const handle = u.pathname.replace(/^\/@?/, "").replace(/\/$/, "");
        return { ...empty, kind, value: handle && !handle.includes("/") ? handle : l };
      }
    }
  } catch {
    // Not a full web address: fall through to "another website".
  }
  return { ...empty, kind: "web", value: l };
}

/**
 * Turns the picker's fields into the link saved on the website.
 * @param {{kind:string, country?:string, number?:string, value?:string}} f
 */
export function buildLink(f) {
  const value = String(f.value ?? "").trim();
  switch (f.kind) {
    case "contact":
      return "#contact";
    case "products":
      return "#menu";
    case "enquire":
      return "#enquire";
    case "page":
      return "#page/" + value;
    case "whatsapp":
      return "https://wa.me/" + fullNumber(f.country ?? "977", f.number);
    case "call":
      return "tel:+" + fullNumber(f.country ?? "977", f.number);
    case "email":
      return "mailto:" + value;
    case "facebook":
    case "instagram":
    case "tiktok": {
      if (/^https?:\/\//i.test(value)) return value.replace(/^http:/i, "https:");
      return SOCIAL[f.kind].base + value.replace(/^@/, "").replace(/\s+/g, "");
    }
    default:
      if (value === "") return "";
      return /^(https:\/\/|#|\/)/i.test(value) ? value : "https://" + value.replace(/^http:\/\//i, "");
  }
}
