import { supabase } from "./supabase.js";
import { hasModule } from "../platform/registry.js";

/**
 * What keeps the switched-on chat bot off the website, or null when nothing does (or it cannot be checked now).
 * The same rule as the website: it is published, and there is an item to order or an open booking page with a service.
 * @returns {Promise<{ text: string, to?: string, link?: string } | null>}
 */
export async function botGap(/** @type {any} */ business) {
  const orders = hasModule(business, "commerce.orders");
  const bookings = hasModule(business, "service.bookings");
  const rows = (/** @type {string} */ table) => supabase.from(table).select("*", { count: "exact", head: true }).eq("business_id", business.id);
  const [site, items, open, services] = await Promise.all([
    rows("websites").eq("is_published", true),
    rows("products").eq("is_available", true),
    bookings ? rows("booking_settings").eq("is_open", true) : { count: 0, error: null },
    bookings ? rows("booking_services").eq("is_active", true) : { count: 0, error: null },
  ]);
  if (site.error || items.error || open.error || services.error) return null;
  if (!site.count) return { text: "Your website is not published.", to: "/editor", link: "Open the editor" };
  if ((orders && items.count) || (open.count && services.count)) return null;
  if (bookings) {
    return orders
      ? { text: "Add an item you sell, or open online booking with at least one service.", to: "/bookings", link: "Go to Bookings" }
      : { text: "Open online booking with at least one service.", to: "/bookings", link: "Go to Bookings" };
  }
  return orders ? { text: "Add an item first: it answers from your item list.", to: "/menu", link: "Add an item" } : { text: "Switch on Online orders above." };
}
