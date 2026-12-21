// Social media links on a business website. Owners often type "@myshop" or "instagram.com/myshop",
// so normalizeSocial() turns those into a full https link. Only the real sites are accepted, so a
// "Facebook" button can never send visitors somewhere else.

export const SOCIAL_SITES = {
  facebook: { label: "Facebook", hosts: ["facebook.com", "fb.com"], base: "https://www.facebook.com/" },
  instagram: { label: "Instagram", hosts: ["instagram.com"], base: "https://www.instagram.com/" },
  tiktok: { label: "TikTok", hosts: ["tiktok.com"], base: "https://www.tiktok.com/@" },
};

const HANDLE = /^[A-Za-z0-9._-]{1,60}$/;

/** True if url is an https link to that social site (or one of its www./m. addresses). */
export function isSocialUrl(kind, url) {
  const site = SOCIAL_SITES[kind];
  if (!site || typeof url !== "string" || url.length > 200) return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|web\.)/, "");
  return site.hosts.includes(host) && u.pathname.length > 1;
}

/**
 * Turn what the owner typed into a safe link, or "" if it cannot be one.
 * "@momo.house" -> https://www.instagram.com/momo.house
 * "facebook.com/momohouse" -> https://www.facebook.com/momohouse
 */
export function normalizeSocial(kind, input) {
  const site = SOCIAL_SITES[kind];
  const raw = typeof input === "string" ? input.trim() : "";
  if (!site || !raw) return "";
  const handle = raw.replace(/^@/, "");
  if (HANDLE.test(handle) && !handle.includes("..") && !/\.(com|net|org)$/i.test(handle)) return site.base + handle;
  const withScheme = /^https?:\/\//i.test(raw) ? raw.replace(/^http:/i, "https:") : "https://" + raw;
  return isSocialUrl(kind, withScheme) ? withScheme : "";
}
