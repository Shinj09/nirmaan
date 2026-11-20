import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

// Only the public "anon" key belongs here. NEVER put the service-role key in frontend code.
export const supabase = supabaseConfigured ? createClient(url, anonKey) : null;