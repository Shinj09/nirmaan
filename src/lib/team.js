// Team helpers shared by Settings and the join page.

export const ROLE_TEXT = {
  owner: { name: "Owner", can: "Everything, including adding or removing admins." },
  admin: { name: "Admin", can: "Edits the website, products and settings. Invites and removes staff." },
  staff: { name: "Staff", can: "Sees and handles orders and enquiries. Cannot change the website or settings." },
};

const CODE_RE = /^[A-HJ-NP-Z2-9]{10}$/;
const PENDING = "nirmaan.join-code";

/** A typed or pasted code, cleaned: spaces and dashes removed, capital letters. "" if it cannot be a code. */
export function cleanCode(text) {
  const c = String(text || "").toUpperCase().replace(/[\s-]/g, "");
  return CODE_RE.test(c) ? c : "";
}

/** The link to send someone. The code is also shown so it can be read out over the phone. */
export function inviteLink(code, origin = window.location.origin) {
  return origin + "/join/" + code;
}

/** Shown as ABCDE-FGHJK so it is easy to read out. */
export function prettyCode(code) {
  return code.slice(0, 5) + "-" + code.slice(5);
}

// Someone who opens an invite link before logging in: remember the code until they have an account.
export function savePendingInvite(code) {
  try {
    if (cleanCode(code)) localStorage.setItem(PENDING, cleanCode(code));
  } catch {
    // Private browsing: they can open the link again after logging in.
  }
}

export function takePendingInvite() {
  try {
    const c = cleanCode(localStorage.getItem(PENDING));
    localStorage.removeItem(PENDING);
    return c;
  } catch {
    return "";
  }
}

/** Password rules shown to the owner, checked before sending. Returns a problem or "". */
export function passwordProblem(next, again) {
  if (next.length < 8) return "Use at least 8 characters.";
  if (next.length > 72) return "Use at most 72 characters.";
  if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) return "Use letters and at least one number.";
  if (next !== again) return "The two new passwords are not the same.";
  return "";
}
