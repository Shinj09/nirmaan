import { supabase } from "./supabase.js";

/** Adds the owner's switches to a business that was loaded with its business_modules. */
export function withModules(/** @type {any} */ business) {
  if (!business) return business;
  const { business_modules: rows, ...rest } = business;
  return { ...rest, modules: Object.fromEntries((rows ?? []).map((r) => [r.module_id, r.is_on])) };
}

/** Switches a module. The database decides whether it may. @returns {Promise<string>} "" or a sentence for the owner */
export async function setModule(/** @type {string} */ businessId, /** @type {string} */ id, /** @type {boolean} */ on) {
  const { error } = await supabase.rpc("set_module", { p_business_id: businessId, p_module: id, p_on: on });
  if (!error) return "";
  return /^[A-Z][^<>]{3,160}\.$/.test(error.message) ? error.message : "This could not be changed. Please try again.";
}
