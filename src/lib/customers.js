import { supabase } from "./supabase.js";

export const PAGE = 30;
/** A sentence for the owner: ours when the database wrote one, else a plain one. */
const sentence = (/** @type {any} */ error, /** @type {string} */ fallback) => {
  if (error.code === "PGRST202") return "The customer list is not on the server yet.";
  return ["22023", "42501", "54000"].includes(error.code) && /^[A-Z][^<>]{3,160}\.$/.test(error.message ?? "") ? error.message : fallback;
};

export async function listCustomers(/** @type {string} */ businessId, { search = "", sort = "recent", offset = 0 } = {}) {
  const { data, error } = await supabase.rpc("customer_list", { p_business_id: businessId, p_search: search, p_sort: sort, p_offset: offset });
  return { rows: data ?? [], error: error ? sentence(error, "Could not load your customers. Please try again.") : "" };
}

export async function customerHistory(/** @type {string} */ businessId, /** @type {string} */ key) {
  const { data, error } = await supabase.rpc("customer_history", { p_business_id: businessId, p_key: key });
  return { rows: data ?? [], error: error ? "Could not load the history. Please try again." : "" };
}

/** @returns {Promise<string>} "" or what went wrong */
export async function saveCustomer(/** @type {string} */ businessId, /** @type {{ name: string, phone: string, email: string, note: string }} */ form, /** @type {boolean} */ isNew) {
  const { error } = await supabase.rpc("save_customer", {
    p_business_id: businessId, p_name: form.name, p_phone: form.phone, p_email: form.email, p_note: form.note, p_new: isNew,
  });
  return error ? sentence(error, "Could not save. Please try again.") : "";
}

/** @returns {Promise<string>} "" or what went wrong */
export async function forgetCustomer(/** @type {string} */ businessId, /** @type {string} */ key) {
  const { error } = await supabase.rpc("forget_customer", { p_business_id: businessId, p_key: key });
  return error ? sentence(error, "Could not remove the details. Please try again.") : "";
}

const count = (/** @type {number} */ n, /** @type {string} */ one, /** @type {string} */ many) => (Number(n) > 0 ? [`${n} ${Number(n) === 1 ? one : many}`] : []);
/** "2 orders · 1 booking", or that there is nothing yet. */
export function contactSummary(/** @type {any} */ c) {
  return [...count(c.orders, "order", "orders"), ...count(c.bookings, "booking", "bookings"), ...count(c.enquiries, "enquiry", "enquiries")].join(" · ") || "Added by hand";
}

const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "short", year: "numeric" });
/** A booking can still be ahead. */
export function lastSeen(/** @type {string} */ iso, now = Date.now()) {
  return (new Date(iso).getTime() > now ? "Coming " : "Last ") + day(iso);
}
export { day as contactDay };
