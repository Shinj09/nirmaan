// The one list of industries and modules. The database keeps the same list (supabase/migrations, newest file with
// "$registry$"), because it must be able to refuse. registry.test.js fails when the two differ, so a change here
// always comes with a migration.
//
// "words" recognise the free text older businesses stored. They are checked in this order, on lower-case letters with one
// space between and around the words, and must mean the same in JavaScript and PostgreSQL: no \b, no \w.

const ALWAYS = ["core.website", "core.enquiries", "core.people", "commerce.items"];
const SCHOOL = [...ALWAYS, "school.classes", "school.marks", "school.notices", "school.fees", "school.admissions", "school.family"];

/** Every module, and the modules it cannot work without. @type {Record<string, string[]>} */
export const MODULES = {
  "core.website": [],
  "core.enquiries": [],
  "core.people": [],
  "commerce.items": [],
  "commerce.orders": ["commerce.items"],
  "commerce.sizes": ["commerce.items"],
  "service.bookings": ["core.people"],
  "school.classes": ["core.people"],
  "school.marks": ["school.classes"],
  "school.notices": ["school.classes"],
  "school.fees": ["school.classes"],
  "school.admissions": ["school.classes"],
  "school.family": ["school.classes"],
};

/**
 * "site" is the kind of website (templates/industries.js); it is saved inside websites, so those five names never change.
 * @typedef {{ id: string, site: "food" | "store" | "school" | "consultancy" | "general", words: string, modules: string[] }} Industry
 * @type {Industry[]}
 */
export const INDUSTRY_LIST = [
  { id: "coaching", site: "school", words: "coaching|tuition|institute", modules: SCHOOL },
  { id: "college", site: "school", words: "college|campus", modules: SCHOOL },
  { id: "school", site: "school", words: "school|academy|montessori|kindergarten|education(?!.*consult)", modules: SCHOOL },
  { id: "salon", site: "store", words: "beauty|salon|parlou?r|barber|makeup| spa | nails? ", modules: [...ALWAYS, "commerce.orders", "service.bookings"] },
  { id: "services", site: "consultancy", words: "consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis", modules: ALWAYS },
  { id: "hotel", site: "food", words: "hotel|resort|homestay|guest ?house|hostel", modules: [...ALWAYS, "commerce.orders"] },
  { id: "restaurant", site: "food", words: "restaurant| caf|bakery|food|momo|kitchen| bar |catering", modules: [...ALWAYS, "commerce.orders"] },
  { id: "clothing", site: "store", words: "clothing|fashion|boutique", modules: [...ALWAYS, "commerce.orders", "commerce.sizes"] },
  { id: "shop", site: "store", words: "shop|store|retail|commerce|cosmetic|pharmacy|mart ", modules: [...ALWAYS, "commerce.orders", "commerce.sizes"] },
  { id: "other", site: "general", words: "", modules: [...ALWAYS, "commerce.orders"] },
];

const byId = new Map(INDUSTRY_LIST.map((i) => [i.id, i]));
const OTHER = /** @type {Industry} */ (byId.get("other"));
const rules = INDUSTRY_LIST.filter((i) => i.words).map((i) => /** @type {const} */ ([i, new RegExp(i.words)]));

/** The industry a business type in words belongs to. The database's industry_of() gives the same answer. */
export function industryOfType(/** @type {unknown} */ type) {
  const words = " " + String(type ?? "").toLowerCase().replace(/[^a-z]+/g, " ") + " ";
  return rules.find(([, re]) => re.test(words))?.[0] ?? OTHER;
}

/** @typedef {{ industry_id?: string | null, business_type?: string | null } | null | undefined} BusinessLike */

/** What the database stored. The words are only used while the database is older than this app. */
export function industryOf(/** @type {BusinessLike} */ business) {
  return byId.get(business?.industry_id ?? "") ?? industryOfType(business?.business_type);
}

/** Whether a business uses a module. This decides what is shown; the database decides what is allowed. */
export function hasModule(/** @type {BusinessLike} */ business, /** @type {string} */ id) {
  if (!(id in MODULES)) throw new Error("Unknown module: " + id);
  return industryOf(business).modules.includes(id);
}
