// Tiny helper for the public business websites (/s/:slug).
// Visitors never log in, so they do not need the full Supabase library (about 60 kB
// compressed). These calls use only the public "anon" key, like supabase.rpc() would.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** The answer index.html already asked for, if any. Each one is used once, so a later call is always fresh. */
function early(key) {
  const calls = /** @type {any} */ (window).earlyCalls;
  const call = calls?.[key];
  if (call) delete calls[key];
  return call;
}

/** @param {string} path @param {unknown} body */
async function post(path, body) {
  if (!url || !anonKey) return { data: null, error: { message: "Not configured." } };
  try {
    const payload = JSON.stringify(body);
    const ask = () => fetch(`${url}${path}`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: payload,
    });
    const started = early(path + payload);
    const res = started ? await started.catch(ask) : await ask();
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) return { data: null, error: { message: String(json?.message || "Request failed.") } };
    return { data: json, error: null };
  } catch {
    return { data: null, error: { message: "Network error." } };
  }
}

/**
 * Call one of the public database functions (get_public_site, place_order, ...).
 * @param {string} name @param {Record<string, unknown>} args
 * @returns {Promise<{data: any, error: {message: string} | null}>}
 */
export function publicRpc(name, args) {
  return post(`/rest/v1/rpc/${encodeURIComponent(name)}`, args);
}

/**
 * Send a file to a storage bucket that takes files from visitors (its rules decide). Answers whether it arrived.
 * @param {string} bucket @param {string} path @param {Blob} blob
 */
export async function publicUpload(bucket, path, blob) {
  if (!url || !anonKey) return false;
  try {
    const res = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": blob.type, "x-upsert": "false" },
      body: blob,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Call a public edge function. Used to ask for owner alerts after an enquiry.
 * @param {string} name @param {Record<string, unknown>} body
 */
export function publicFunction(name, body) {
  return post(`/functions/v1/${encodeURIComponent(name)}`, body);
}
