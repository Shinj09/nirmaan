import { hasModule, industryOf, switchableModules } from "./registry.js";

// A website must not promise what its owner switched off. This finds such words; it never changes the owner's text.

/** @type {Record<string, { says: RegExp, name: string }>} */
const PROMISES = {
  "commerce.orders": {
    name: "online orders",
    says: /\border(?:s|ing)?\s+(?:now|online|here|today|from|on|via|through)\b|\bshop (?:now|online)\b|\bbuy (?:now|online)\b|\badd to cart\b|\bcheckout\b|\bpay online\b|\bcash on delivery\b|\b(?:home|free|fast) delivery\b|अर्डर|डेलिभरी/i,
  },
  "service.bookings": { name: "online booking", says: /\bbook(?:ing)?s?\s+(?:now|online|a time|a slot|an? appointment|your)\b|\bonline booking\b|अनलाइन बुक|बुक गर्नुहोस्/i },
  "school.admissions": { name: "online admissions", says: /\bappl(?:y|ication)s?\s+(?:online|on this website)\b|\bonline (?:application|admission)s?\b|अनलाइन (?:आवेदन|भर्ना)/i },
};

/** The parts this kind of business could use on its website, but its owner switched off. */
export function switchedOff(/** @type {import("./registry.js").BusinessLike} */ business) {
  return switchableModules(industryOf(business)).filter((id) => id in PROMISES && !hasModule(business, id));
}

/** Whether a text promises one of the switched-off parts. */
export function promises(/** @type {unknown} */ text, /** @type {string[]} */ off) {
  return typeof text === "string" && off.some((id) => PROMISES[id].says.test(text));
}

// Addresses and colours are not read by visitors, and reviews are other people's words.
const SKIP = /url|link|image|colou?r|kind|type|slug|^id$/i;

/** @returns {{ id: string, name: string, text: string }[]} the first few texts that promise a switched-off part */
export function brokenPromises(/** @type {any} */ site, /** @type {string[]} */ off, max = 5) {
  const found = /** @type {{ id: string, name: string, text: string }[]} */ ([]);
  if (!off.length) return found;
  /** @param {any} value */
  function read(value) {
    if (found.length >= max) return;
    if (typeof value === "string") {
      const id = off.find((x) => PROMISES[x].says.test(value));
      if (id && !found.some((f) => f.text === value)) found.push({ id, name: PROMISES[id].name, text: value });
    } else if (Array.isArray(value)) value.forEach(read);
    else if (value && typeof value === "object" && value.type !== "testimonials") {
      for (const [key, v] of Object.entries(value)) if (!SKIP.test(key)) read(v);
    }
  }
  read({ brand: site?.brand, seo: site?.seo, sections: site?.sections, pages: site?.pages });
  return found;
}

/** Short enough for a list. */
export const excerpt = (/** @type {string} */ text) => (text.length > 70 ? text.slice(0, 67).trimEnd() + "..." : text);
