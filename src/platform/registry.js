// The one list of industries and modules. The database keeps the same list (supabase/migrations, newest file with
// "$registry$"), because it must be able to refuse. registry.test.js fails when the two differ, so a change here
// always comes with a migration.
//
// "words" recognise the free text older businesses stored. They are checked in this order, on lower-case letters with one
// space between and around the words, and must mean the same in JavaScript and PostgreSQL: no \b, no \w.

const BASICS = ["core.website", "core.enquiries", "core.people", "commerce.items"];
// Schools know families through People and Admissions, so they have no customer list.
const ALWAYS = [...BASICS, "core.customers"];
const SCHOOL = [...BASICS, "school.classes", "school.marks", "school.notices", "school.fees", "school.admissions", "school.family"];

/**
 * Every module, the modules it cannot work without, and whether an owner may switch it. The basics always stay on.
 * The other school modules also decide what parents see, so they are not switchable yet.
 * @type {Record<string, { needs: string[], switchable: boolean }>}
 */
export const MODULES = {
  "core.website": { needs: [], switchable: false },
  "core.enquiries": { needs: [], switchable: false },
  "core.people": { needs: [], switchable: false },
  "core.customers": { needs: [], switchable: false },
  "commerce.items": { needs: [], switchable: false },
  "commerce.orders": { needs: ["commerce.items"], switchable: true },
  "commerce.sizes": { needs: ["commerce.items"], switchable: true },
  "commerce.bot": { needs: ["commerce.items"], switchable: true },
  "commerce.tables": { needs: ["commerce.items", "core.customers"], switchable: true },
  "service.bookings": { needs: ["core.people"], switchable: true },
  "school.classes": { needs: ["core.people"], switchable: false },
  "school.marks": { needs: ["school.classes"], switchable: false },
  "school.notices": { needs: ["school.classes"], switchable: false },
  "school.fees": { needs: ["school.classes"], switchable: false },
  "school.admissions": { needs: ["school.classes"], switchable: true },
  "school.family": { needs: ["school.classes"], switchable: false },
  "school.photos": { needs: ["school.classes"], switchable: true },
};

/**
 * "site" is the kind of website (templates/industries.js); it is saved inside websites, so those five names never change.
 * "modules" are on from the start, "optional" ones can be switched on.
 * @typedef {{ id: string, site: "food" | "store" | "school" | "consultancy" | "general", words: string, modules: string[], optional: string[] }} Industry
 * @type {Industry[]}
 */
export const INDUSTRY_LIST = [
  { id: "coaching", site: "school", words: "coaching|tuition|institute", modules: SCHOOL, optional: ["school.photos"] },
  { id: "college", site: "school", words: "college|campus", modules: SCHOOL, optional: ["school.photos"] },
  { id: "school", site: "school", words: "school|academy|montessori|kindergarten|education(?!.*consult)", modules: SCHOOL, optional: ["school.photos"] },
  { id: "salon", site: "store", words: "beauty|salon|parlou?r|barber|makeup| spa | nails? ", modules: [...ALWAYS, "commerce.orders", "service.bookings"], optional: ["commerce.sizes", "commerce.bot"] },
  { id: "services", site: "consultancy", words: "consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis", modules: ALWAYS, optional: [] },
  { id: "hotel", site: "food", words: "hotel|resort|homestay|guest ?house|hostel", modules: [...ALWAYS, "commerce.orders"], optional: ["commerce.sizes", "commerce.bot", "commerce.tables"] },
  { id: "restaurant", site: "food", words: "restaurant| caf|bakery|food|momo|kitchen| bar |catering", modules: [...ALWAYS, "commerce.orders", "commerce.tables"], optional: ["commerce.sizes", "commerce.bot"] },
  { id: "clothing", site: "store", words: "clothing|fashion|boutique", modules: [...ALWAYS, "commerce.orders", "commerce.sizes"], optional: ["commerce.bot"] },
  { id: "shop", site: "store", words: "shop|store|retail|commerce|cosmetic|pharmacy|mart ", modules: [...ALWAYS, "commerce.orders", "commerce.sizes"], optional: ["commerce.bot"] },
  { id: "other", site: "general", words: "", modules: [...ALWAYS, "commerce.orders"], optional: ["commerce.sizes", "commerce.bot"] },
];

const byId = new Map(INDUSTRY_LIST.map((i) => [i.id, i]));
const OTHER = /** @type {Industry} */ (byId.get("other"));
const rules = INDUSTRY_LIST.filter((i) => i.words).map((i) => /** @type {const} */ ([i, new RegExp(i.words)]));

/** The industry a business type in words belongs to. The database's industry_of() gives the same answer. */
export function industryOfType(/** @type {unknown} */ type) {
  const words = " " + String(type ?? "").toLowerCase().replace(/[^a-z]+/g, " ") + " ";
  return rules.find(([, re]) => re.test(words))?.[0] ?? OTHER;
}

/** "modules" holds only what the owner changed: { "commerce.orders": false }.
 * @typedef {{ industry_id?: string | null, business_type?: string | null, modules?: Record<string, boolean> } | null | undefined} BusinessLike */

/** What the database stored. The words are only used while the database is older than this app. */
export function industryOf(/** @type {BusinessLike} */ business) {
  return byId.get(business?.industry_id ?? "") ?? industryOfType(business?.business_type);
}

/** Whether a business uses a module. This decides what is shown; the database (business_has_module) decides what is allowed. */
export function hasModule(/** @type {BusinessLike} */ business, /** @type {string} */ id) {
  if (!(id in MODULES)) throw new Error("Unknown module: " + id);
  const { modules, optional } = industryOf(business);
  if (!modules.includes(id) && !optional.includes(id)) return false;
  return business?.modules?.[id] ?? modules.includes(id);
}

/** The modules the owner of this kind of business may switch. */
export function switchableModules(/** @type {Industry} */ industry) {
  return [...industry.modules, ...industry.optional].filter((id) => MODULES[id].switchable);
}
