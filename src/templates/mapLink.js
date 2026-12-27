// The exact place of a business on Google Maps. Only real Google Maps links are accepted, so a
// "Get directions" button can never send visitors somewhere else.

const LAT_LNG = /^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/;

/** Google's own address for directions to a point. */
export const directionsTo = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`;

export function isMapUrl(url) {
  if (typeof url !== "string" || url.length > 600) return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (host === "maps.app.goo.gl") return u.pathname.length > 1;
  if (host === "goo.gl") return /^\/maps\/.+/.test(u.pathname);
  if (/^maps\.google\.(com|com\.np)$/.test(host)) return true;
  return /^(www\.)?google\.(com|com\.np)$/.test(host) && /^\/maps(\/|$)/.test(u.pathname);
}

/** A pasted Google Maps link, or "27.70, 85.32", as a safe link. "" when it is neither. */
export function normalizeMap(input) {
  const raw = typeof input === "string" ? input.trim() : "";
  const point = LAT_LNG.exec(raw);
  if (point) return Math.abs(Number(point[1])) <= 90 && Math.abs(Number(point[2])) <= 180 ? directionsTo(point[1], point[2]) : "";
  // The Share button of the app copies the name of the place before the link.
  const link = /https?:\/\/\S+/i.exec(raw)?.[0] ?? (raw && !/\s/.test(raw) ? "https://" + raw : "");
  const safe = link.replace(/^http:/i, "https:");
  return isMapUrl(safe) ? safe : "";
}
