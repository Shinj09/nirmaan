import { sumAmounts } from "./fees.js";
import { supabase } from "./supabase.js";

// Tables of a restaurant and what people owe (migration 0044). The database checks every price, total and person again.

export const MAX_TABLES = 200;

/** @typedef {{ id: string, name: string, unit_price: number | string, quantity: number, added_by_name: string, created_at: string }} TableItem */
/** @typedef {{ id: string, table_no: number, opened_at: string, table_items: TableItem[] }} Bill */

/** How many tables there are (0: not set up yet) and every open bill. */
export async function loadTables(/** @type {string} */ businessId) {
  const [setup, bills] = await Promise.all([
    supabase.from("table_setup").select("tables").eq("business_id", businessId).maybeSingle(),
    supabase.from("table_bills").select("id, table_no, opened_at, table_items(id, name, unit_price, quantity, added_by_name, created_at)")
      .eq("business_id", businessId).order("table_no").order("created_at", { referencedTable: "table_items" }),
  ]);
  return { tables: Number(setup.data?.tables ?? 0), bills: /** @type {Bill[]} */ (bills.data ?? []), error: setup.error || bills.error ? "Could not load the tables. Please try again." : "" };
}

/** What can be ordered now: sold out items and sizes are left out. */
export async function loadMenu(/** @type {string} */ businessId) {
  const { data, error } = await supabase.from("products").select("id, name, price, product_variants(id, size, colour, stock)")
    .eq("business_id", businessId).eq("in_stock", true).order("sort_order").order("name").limit(1000);
  return { items: sellable(data ?? [], []).filter((i) => i.left !== 0), error: error ? "Could not load the menu. Please try again." : "" };
}

/** Everything that can be sold, one row per size or colour. */
export function sellable(/** @type {any[]} */ products, /** @type {any[]} */ services) {
  return [
    ...services.map((s) => ({ key: s.id, kind: "service", id: s.id, name: s.name, price: s.price, left: null })),
    ...products.flatMap((p) => p.product_variants?.length
      ? p.product_variants.map((v) => ({ key: v.id, kind: "product", id: p.id, variant: v.id, name: `${p.name} (${[v.size, v.colour].filter(Boolean).join(", ")})`, price: p.price, left: v.stock }))
      : [{ key: p.id, kind: "product", id: p.id, name: p.name, price: p.price, left: null }]),
  ];
}

export const billSum = (/** @type {{ unit_price: number | string, quantity: number }[]} */ items) => sumAmounts(items.map((i) => Number(i.unit_price) * i.quantity));

/** "25 min" or "2 h 5 min" since a table was opened. */
export function openFor(/** @type {string} */ since, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(since)) / 60000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/**
 * One entry per person. Same name and phone is the same person. A sale without a name stays on its own: nobody knows whose it is.
 * @param {any[]} rows from credit_list, oldest first
 */
export function debtors(rows) {
  /** @type {Map<string, { key: string, name: string, phone: string, owed: number, total: number, sales: any[] }>} */
  const people = new Map();
  for (const r of rows) {
    const key = r.customer ? r.customer.trim().toLowerCase().replace(/\s+/g, " ") + "|" + r.phone.replace(/\D/g, "").slice(-10) : r.sale_id;
    const person = people.get(key) ?? { key, name: r.customer || r.note || "No name written", phone: r.phone, owed: 0, total: 0, sales: [] };
    person.owed = sumAmounts([person.owed, r.still_owed]);
    person.total = sumAmounts([person.total, r.total]);
    person.sales.push(r);
    people.set(key, person);
  }
  return [...people.values()].sort((a, b) => b.owed - a.owed);
}
