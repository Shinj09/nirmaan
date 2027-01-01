// What the assistant may suggest, checked in the app before any confirm card is shown.
// The AI only proposes; the person confirms; the database still checks their role when saving.

export const PAGE_PATHS = {
  dashboard: "/dashboard",
  orders: "/orders",
  enquiries: "/enquiries",
  items: "/menu",
  people: "/people",
  attendance: "/attendance",
  editor: "/editor",
  ai: "/ai",
  settings: "/settings",
  share: "/share",
  // School pages. Only schools have them, so cleanAction also checks the person's own menu.
  messages: "/messages",
  classes: "/classes",
  marks: "/marks",
  notices: "/notices",
  calendar: "/calendar",
  fees: "/fees",
  admissions: "/admissions",
  sales: "/sales",
  analytics: "/analytics",
};
const ADMIN_PAGES = new Set(["items", "people", "editor", "ai", "share", "fees", "admissions", "analytics"]);

const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

function price(v) {
  // "Rs. 1,850" and "1850" both mean 1850; words like "ask" are not a price.
  const s = typeof v === "string" ? v.replace(/rs\.?|npr|[,\s]/gi, "") : "";
  const n = typeof v === "string" ? (/^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? Math.round(n * 100) / 100 : null;
}

/**
 * @param {any} action what the server sent
 * @param {{ role: string|null, products: {id: string}[], hasPhoto: boolean, pages?: Set<string> }} ctx
 *   pages: the paths in the person's own dashboard menu; when given, "open" goes only there.
 * @returns {null | {type: "add_item", name: string, price: number, category: string, description: string, usePhoto: boolean}
 *   | {type: "read_daybook"} | {type: "read_menu"} | {type: "edit_item", itemId: string, changes: Record<string, any>} | {type: "open", page: string, path: string}}
 */
export function cleanAction(action, { role, products, hasPhoto, pages }) {
  if (!action || typeof action !== "object") return null;
  const admin = role === "owner" || role === "admin";

  if (action.type === "open") {
    const path = PAGE_PATHS[action.page];
    if (!path || (!admin && ADMIN_PAGES.has(action.page))) return null;
    // A shop has no Fees page and a school has no Orders page: offer only what their menu shows.
    if (pages && !pages.has(path)) return null;
    return { type: "open", page: action.page, path };
  }
  if (!admin) return null;

  // The app then sends the photo again, sharper, to be read line by line.
  if (action.type === "read_daybook") return hasPhoto ? { type: "read_daybook" } : null;
  // A whole menu or price list: the Menu page reads it and shows every item to check.
  if (action.type === "read_menu") return hasPhoto ? { type: "read_menu" } : null;

  if (action.type === "add_item") {
    const name = text(action.name, 100);
    const p = price(action.price);
    if (!name || p === null) return null;
    return {
      type: "add_item",
      name,
      price: p,
      category: text(action.category, 60),
      description: text(action.description, 300),
      usePhoto: hasPhoto && action.usePhoto !== false,
    };
  }

  if (action.type === "edit_item") {
    if (!products.some((p) => p.id === action.itemId)) return null;
    const c = action.changes && typeof action.changes === "object" ? action.changes : {};
    /** @type {Record<string, any>} */
    const changes = {};
    if (text(c.name, 100)) changes.name = text(c.name, 100);
    if (c.price !== undefined && price(c.price) !== null) changes.price = price(c.price);
    if (typeof c.category === "string") changes.category = text(c.category, 60);
    if (typeof c.description === "string") changes.description = text(c.description, 300);
    // "Out of stock" marks an item sold out: it stays on the website, greyed out, and cannot be ordered.
    // Hiding an item is left to the products page, so the assistant never takes one off the website.
    if (typeof c.available === "boolean") changes.in_stock = c.available;
    if (Object.keys(changes).length === 0) return null;
    return { type: "edit_item", itemId: action.itemId, changes };
  }
  return null;
}
