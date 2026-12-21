import { supabase } from "./supabase.js";

// Calls the "ai-builder" server function. Returns { data } or { error: "message for the owner" }.
export async function callBuilder(body) {
  const { data, error } = await supabase.functions.invoke("ai-builder", { body });
  if (error) {
    let msg = "Could not reach the AI. Please try again.";
    try {
      const j = await error.context.json();
      if (j?.error) msg = j.error;
    } catch {
      /* keep the default message */
    }
    return { error: msg };
  }
  return { data };
}
