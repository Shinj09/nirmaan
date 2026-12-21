import { supabase } from "./supabase.js";

// Calls the "assistant" server function. Returns { data } or { error: "message for the person" }.
export async function callAssistant(body) {
  const { data, error } = await supabase.functions.invoke("assistant", { body });
  if (error) {
    let msg = "Could not reach the assistant. Please try again.";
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
