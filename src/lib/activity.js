import { supabase } from "./supabase.js";
import { MODULE_TEXT } from "../platform/moduleText.js";

const FIELD = {
  qr_on: "pay first on or off", cod_on: "Order on WhatsApp on or off", qr_text: "the payment QR", payee_name: "the name on the QR", instructions: "the payment note", whatsapp: "the WhatsApp number for payments", staff_confirm: "whether staff can confirm payments",
  name: "name", business_type: "business type", phone: "phone", location: "location", description: "description",
};
const fields = (/** @type {any} */ d) => (Array.isArray(d.fields) ? d.fields : []).map((f) => FIELD[f] ?? f).join(", ");

/**
 * One line of the activity log, in plain words. A name is empty when that person's account is gone.
 * @param {{ action: string, details?: any, actor?: string | null, subject?: string | null }} row
 */
export function activityText({ action, details, actor, subject }) {
  const d = details ?? {};
  const who = actor || "Someone";
  const whom = subject || "a team member";
  switch (action) {
    case "member_joined": return `${subject || "Someone"} joined the team as ${d.role}`;
    case "member_role": return `${who} changed ${whom} from ${d.from} to ${d.to}`;
    case "member_removed": return actor && actor !== subject ? `${who} removed ${whom} from the team` : `${subject || "A team member"} left the team`;
    case "payment_settings": return d.first ? `${who} set up the payment settings` : `${who} changed the payment settings: ${fields(d)}`;
    case "payment_method": return `${who} ${d.did === "added" ? "added" : d.did === "removed" ? "removed" : "changed"} the way to pay "${d.name}"`;
    case "profile": return `${who} changed the business profile: ${fields(d)}`;
    case "website_published": return `${who} published the website`;
    case "website_unpublished": return `${who} took the website offline`;
    case "order_deleted": return `${who} deleted order #${d.order_no} (Rs. ${Number(d.total).toLocaleString("en-IN")})`;
    case "fee_payment_voided": return `${who} voided fee receipt ${d.receipt_no} (Rs. ${Number(d.amount).toLocaleString("en-IN")})`;
    case "table_item_removed": return `${who} took ${d.count} x ${d.name} off the bill of table ${d.table} (Rs. ${(Number(d.price) * Number(d.count)).toLocaleString("en-IN")})`;
    case "module": return `${who} switched ${MODULE_TEXT[d.module]?.name ?? "a part"} ${d.on ? "on" : "off"}`;
    default: return `${who} changed something`;
  }
}

/** @param {string} businessId @param {number | null} [before] the smallest id already shown */
export async function loadActivity(businessId, before = null) {
  const { data, error } = await supabase.rpc("business_activity_list", { p_business_id: businessId, p_before: before });
  return { rows: data ?? [], error };
}
