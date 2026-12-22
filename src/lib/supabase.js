import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

// True when this tab was opened from a "reset your password" email. It is read before
// createClient, because the client removes these details from the address.
const openedFromResetEmail =
  typeof window !== "undefined" && /[#&]type=recovery(&|$)/.test(window.location.hash);

// Only the public "anon" key belongs here. NEVER put the service-role key in frontend code.
export const supabase = supabaseConfigured ? createClient(url, anonKey) : null;

// Finishes once Supabase has checked a reset link opened in this tab, and never otherwise.
// It must listen right here: Supabase says it only once, before the first page has loaded.
/** @type {Promise<void>} */
export const resetLinkAccepted = new Promise((resolve) => {
  if (!supabase || !openedFromResetEmail) return;
  supabase.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") resolve();
  });
});