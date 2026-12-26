// Shop items (migration 0023): the shape websites get, the badge list, sale maths and photo helpers.
// Nothing here talks to the server, so the public website and the dashboard can both use it.

/** The columns a website preview needs: the same keys get_public_products sends to visitors. */
export const PRODUCT_COLUMNS = "id, name, description, price, category, image_url, in_stock, compare_at_price, brand, badge, gallery, product_variants(id, size, colour, stock, sort_order), size_charts(rows)";

/** One main photo plus up to 4 more. The database checks the same limit. */
export const MAX_PHOTOS = 5;

/** The fixed badge list. The database refuses anything else. */
export const BADGES = [
  { id: "", label: "No badge" },
  { id: "new", label: "New" },
  { id: "bestseller", label: "Best seller" },
  { id: "limited", label: "Limited" },
];

/** @param {unknown} id */
export function badgeLabel(id) {
  return (id && BADGES.find((b) => b.id === id)?.label) || "";
}

/**
 * All of an item's photo links, the main one first, each once.
 * @param {{ image_url?: string | null, gallery?: unknown } | null | undefined} p
 */
export function productPhotos(p) {
  const extra = Array.isArray(p?.gallery) ? p.gallery : [];
  const all = [p?.image_url, ...extra].filter((u) => typeof u === "string" && u !== "");
  return [...new Set(all)].slice(0, MAX_PHOTOS);
}

/** True when there is a was-price above the price. The customer still pays the price. */
export function onSale(price, compareAt) {
  const p = Number(price);
  const c = Number(compareAt);
  return compareAt !== null && compareAt !== undefined && compareAt !== "" && p >= 0 && c > p;
}

/**
 * Percent off, rounded down so the website never claims more than the truth. 0 when not on sale.
 * A sale of less than 1% gives 0 too: show "Sale" without a number then.
 */
export function salePercent(price, compareAt) {
  if (!onSale(price, compareAt)) return 0;
  const p = Number(price);
  const c = Number(compareAt);
  return Math.floor(((c - p) / c) * 100);
}

/**
 * What a sold-out item is called on the website and the products page. A school's programme is full, not sold out.
 * @param {string} industry the website industry (food, store, school, consultancy, general)
 */
export function soldOutLabel(industry) {
  if (industry === "school") return "Seats full";
  if (industry === "consultancy") return "Not available now";
  return "Sold out";
}

/**
 * An item that is not sold out. Old rows and old servers have no in_stock value: they count as in stock.
 * An item with sizes or colours is also sold out when no pieces are left of any of them.
 */
export function inStock(p) {
  const pieces = p?.options?.map((o) => o.left) ?? p?.product_variants?.map((v) => v.stock) ?? [];
  return p?.in_stock !== false && (pieces.length === 0 || pieces.some((n) => n > 0));
}

/**
 * Plain words for what the database said when an item could not be saved.
 * @param {{ message?: string } | null | undefined} error
 */
export function productSaveError(error) {
  const text = String(error?.message ?? "");
  if (text.includes("products_badge_check")) return "Pick a badge from the list.";
  if (text.includes("products_brand_check")) return "A brand can have at most 60 letters.";
  if (text.includes("products_compare_at_price_check")) return "The was-price cannot be below zero.";
  if (text.includes("products_gallery_check")) return "An item can have at most 5 photos, each added on this page.";
  if (text.includes("products_image_url_check")) return "Please add the photo again on this page, then save.";
  // A server without migration 0023 does not know the new columns yet.
  if (/compare_at_price|in_stock|gallery|brand|badge/.test(text) && /column|schema cache/i.test(text)) {
    return "The shop update is not on the server yet, so this cannot be saved. Please try again later.";
  }
  return text || "Could not save. Please try again.";
}
