// Which business is open, for people who belong to several (a shop owner who also teaches at a school).
// This only chooses between businesses the database already says they belong to. It never gives access.

const STORE = "nirmaan.business";

/** Safe storage: private browsing may refuse it. @param {() => Storage} get */
const attempt = (get, /** @type {(s: Storage) => any} */ job) => {
  try {
    return job(get());
  } catch {
    return null;
  }
};

/** This tab's choice first, so two tabs can show two businesses. Another person's choice on this device is ignored. */
export function savedBusiness(/** @type {string} */ userId) {
  const read = (/** @type {Storage} */ s) => {
    const [who, id] = (s.getItem(STORE) ?? "").split(":");
    return who === userId ? id || null : null;
  };
  return attempt(() => sessionStorage, read) ?? attempt(() => localStorage, read);
}

export function rememberBusiness(/** @type {string} */ userId, /** @type {string} */ businessId) {
  const write = (/** @type {Storage} */ s) => s.setItem(STORE, userId + ":" + businessId);
  attempt(() => sessionStorage, write);
  attempt(() => localStorage, write);
}

/**
 * The first wanted business they really belong to, else the one they joined first.
 * @template {{ businesses: { id: string } }} M
 * @param {M[]} memberships oldest first
 * @param {(string | null | undefined)[]} wanted in order of preference
 * @returns {M | null}
 */
export function pickMembership(memberships, wanted) {
  for (const id of wanted) {
    const found = id && memberships.find((m) => m.businesses.id === id);
    if (found) return found;
  }
  return memberships[0] ?? null;
}

/** Opening this address switches to a business. A full page load, so nothing of the other business stays on screen. */
export function businessAddress(/** @type {string} */ businessId, path = "/dashboard") {
  return path + (path.includes("?") ? "&" : "?") + "b=" + encodeURIComponent(businessId);
}

/** The business named in the address, and the address without it. */
export function businessFromAddress(/** @type {string} */ search) {
  const params = new URLSearchParams(search);
  const id = params.get("b");
  params.delete("b");
  const rest = params.toString();
  return { id, search: rest ? "?" + rest : "" };
}

const ROWS = "nirmaan.workspace";

/** The businesses this person had last time, so the dashboard can start before the database answers. Only a head start: the answer replaces it, and the database still decides what they may read. */
export function savedRows(/** @type {string} */ userId) {
  const kept = attempt(() => localStorage, (s) => JSON.parse(s.getItem(ROWS) ?? "null"));
  return kept?.who === userId && Array.isArray(kept.rows) ? /** @type {any[]} */ (kept.rows) : [];
}

export function rememberRows(/** @type {string} */ userId, /** @type {any[]} */ rows) {
  attempt(() => localStorage, (s) => s.setItem(ROWS, JSON.stringify({ who: userId, rows })));
}

/** After logging out nothing about the businesses stays on the device. */
export function forgetRows() {
  attempt(() => localStorage, (s) => s.removeItem(ROWS));
}
