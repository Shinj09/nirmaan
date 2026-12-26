// Sizes, colours, counted pieces and size charts (migration 0027). Nothing here talks to the server.
import { industryFromType } from "../templates/industries.js";
import { isSalon } from "./booking.js";

/** The database allows the same number. */
export const MAX_OPTIONS = 60;

/** What a size chart can hold: the largest body, in inches, that a size fits. */
export const MEASURES = [
  { id: "chest", label: "Chest or bust" },
  { id: "waist", label: "Waist" },
  { id: "hips", label: "Hips" },
];

/** Shops of every kind can sell in sizes and colours; menus, schools and salons do not need them. */
export function sellsSizes(type) {
  return industryFromType(type) === "store" && !isSalon(type);
}

/** "M, Red", "M" or "Red" */
export function optionName(o) {
  return [o?.size, o?.colour].filter(Boolean).join(", ");
}

/**
 * An item's sizes and colours, in the shop's order. Visitors get them as "options" with at most 5 "left";
 * the owner's own preview reads the table, so both shapes are understood.
 * @returns {{ id: string, size: string, colour: string, left: number }[]}
 */
export function productOptions(p) {
  if (Array.isArray(p?.options)) return p.options;
  if (!Array.isArray(p?.product_variants)) return [];
  return [...p.product_variants].sort((a, b) => a.sort_order - b.sort_order)
    .map((v) => ({ id: v.id, size: v.size, colour: v.colour, left: Math.min(v.stock, 5) }));
}

/** The rows of an item's size chart, or an empty list. */
export function chartRows(p) {
  const rows = p?.size_chart ?? p?.size_charts?.rows;
  return Array.isArray(rows) ? rows : [];
}

/** A cart line is an item, or an item in one size and colour. */
export const cartKey = (productId, optionId = "") => (optionId ? productId + ":" + optionId : productId);

/** Finds what a cart line stands for. Null when it can no longer be bought. */
export function cartLine(products, key) {
  const [id, optionId = ""] = String(key).split(":");
  const p = products.find((x) => x.id === id);
  if (!p || p.in_stock === false) return null;
  const options = productOptions(p);
  if (!options.length) return optionId ? null : { product: p, option: null, name: p.name, max: 50 };
  const option = options.find((o) => o.id === optionId);
  if (!option || option.left < 1) return null;
  // 5 means "5 or more": the database has the real count.
  return { product: p, option, name: p.name + " (" + optionName(option) + ")", max: option.left < 5 ? option.left : 50 };
}

/**
 * The smallest size that fits every measurement given.
 * @returns {string | null} null when nothing useful was typed, "" when no size is large enough
 */
export function suggestSize(rows, body) {
  const given = MEASURES.map((m) => m.id).filter((m) => Number(body?.[m]) > 0 && rows.some((r) => Number(r[m]) > 0));
  if (!given.length) return null;
  const fit = rows.find((r) => given.every((m) => Number(body[m]) <= Number(r[m])));
  return fit ? fit.size : "";
}

const words = (text) => {
  const seen = new Set();
  return String(text ?? "").split(/[,\n]/).map((w) => w.trim()).filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
};

let lastKey = 0;
/** One line of the owner's form. "was" is the saved count, so sales made meanwhile are not overwritten. */
export function optionLine(v = {}) {
  return { key: ++lastKey, id: v.id ?? null, size: v.size ?? "", colour: v.colour ?? "", stock: v.id ? String(v.stock) : "", was: v.stock ?? null };
}

/** Adds every size and colour pair that is not in the list yet. */
export function addPairs(lines, sizesText, coloursText) {
  const sizes = words(sizesText);
  const colours = words(coloursText);
  if (!sizes.length && !colours.length) return lines;
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const next = [...lines];
  for (const colour of colours.length ? colours : [""]) {
    for (const size of sizes.length ? sizes : [""]) {
      if (!next.some((l) => same(l.size, size) && same(l.colour, colour))) next.push(optionLine({ size, colour }));
    }
  }
  return next;
}

/** Plain words for a mistake in the owner's list, or "". */
export function optionsProblem(lines) {
  if (lines.length > MAX_OPTIONS) return "An item can have at most " + MAX_OPTIONS + " sizes and colours.";
  const seen = new Set();
  for (const l of lines) {
    const name = optionName({ size: l.size.trim(), colour: l.colour.trim() });
    if (!name) return "Each line needs a size or a colour.";
    if (seen.has(name.toLowerCase())) return name + " is in the list twice.";
    seen.add(name.toLowerCase());
    if (!/^\d{1,5}$/.test(l.stock.trim())) return "Type how many pieces you have of " + name + ". Use 0 if there are none.";
  }
  return "";
}

/** What save_variants gets. */
export const optionPayload = (lines) => lines.map((l) => ({
  ...(l.id ? { id: l.id, was: l.was } : {}), size: l.size.trim(), colour: l.colour.trim(), stock: Number(l.stock),
}));

/** Checks a chart typed by the owner. Sizes go from small to large, or the helper would suggest a wrong one. */
export function readChart(lines) {
  const rows = [];
  for (const l of lines) {
    const size = l.size.trim();
    const row = /** @type {Record<string, any>} */ ({ size });
    for (const { id } of MEASURES) {
      if (!String(l[id] ?? "").trim()) continue;
      const n = Number(l[id]);
      if (!(n >= 5 && n <= 100)) return { error: "Measurements are in inches, from 5 to 100." };
      row[id] = n;
    }
    const filled = Object.keys(row).length > 1;
    if (!size && !filled) continue;
    if (!size || !filled) return { error: "Each line needs a size and at least one measurement." };
    rows.push(row);
  }
  if (!rows.length) return { error: "Add at least one size." };
  for (const { id, label } of MEASURES) {
    const column = rows.map((r) => r[id]);
    if (column.some((n) => n !== undefined) && column.some((n) => n === undefined)) return { error: "Fill in " + label.toLowerCase() + " for every size, or for none." };
    if (column.some((n, i) => i > 0 && n < column[i - 1])) return { error: "Start with the smallest size: " + label.toLowerCase() + " must not get smaller further down." };
  }
  return { rows };
}
