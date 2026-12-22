// Website Studio helpers: drafts, published versions, preview links and the order of sections.
import { formatBS } from "./bsDate.js";
import { localDay } from "./people.js";

/**
 * Turns a database error from the website functions into a sentence for owners.
 * @param {{ code?: string, message?: string } | null | undefined} error
 * @param {string} [fallback]
 */
export function studioError(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return "";
  const code = error.code || "";
  const message = error.message || "";
  // The database change for drafts is not on this server yet (missing function, table or column).
  if (["PGRST202", "PGRST204", "PGRST205", "42P01", "42703", "42883"].includes(code)) {
    return "Drafts and version history are not set up on this server yet.";
  }
  if (code === "42501") return /row-level security|permission denied/i.test(message) || !message ? "Only the owner or an admin can do this." : message;
  if (code === "22023" && message) return message;
  return fallback;
}

/**
 * The private preview address for a link code, or "" when there is no link.
 * @param {string} origin like "https://example.com"
 * @param {string | null | undefined} token
 */
export function previewUrl(origin, token) {
  return token ? origin.replace(/\/+$/, "") + "/preview/" + token : "";
}

let made = 0;
/** A key that stays with a section while it moves, so React and drag-and-drop keep track of it. */
export function sectionKey() {
  made += 1;
  return "s" + made + "-" + Math.random().toString(36).slice(2, 8);
}

/** @param {number} n */
export function sectionKeys(n) {
  return Array.from({ length: n }, () => sectionKey());
}

/**
 * Puts the sections in the order of `nextKeys`, a reordering of `keys`. Null when the keys do not match.
 * @template T
 * @param {T[]} sections
 * @param {string[]} keys one per section, same order
 * @param {string[]} nextKeys
 * @returns {T[] | null}
 */
export function reorderSections(sections, keys, nextKeys) {
  if (keys.length !== sections.length || nextKeys.length !== keys.length) return null;
  const at = new Map(keys.map((k, i) => [k, i]));
  if (new Set(nextKeys).size !== nextKeys.length || nextKeys.some((k) => !at.has(k))) return null;
  return nextKeys.map((k) => sections[/** @type {number} */ (at.get(k))]);
}

/**
 * Swaps item i with its neighbour (dir -1: up, 1: down). The same list when that is not possible.
 * @template T
 * @param {T[]} list
 * @param {number} i
 * @param {number} dir
 * @returns {T[]}
 */
export function moveAt(list, i, dir) {
  const j = i + dir;
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/**
 * When a version was published, as a Nepali date and 24-hour time: "7 Poush 2083, 14:05".
 * @param {string | null | undefined} iso
 */
export function versionWhen(iso) {
  const d = new Date(iso || "");
  if (Number.isNaN(d.getTime())) return "";
  return formatBS(localDay(d)) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * The status shown at the top of the editor.
 * @param {{ dirty: boolean, hasDraft: boolean, isPublished: boolean }} s
 * @returns {{ label: string, tone: "warn" | "info" | "good" | "neutral" }}
 */
export function studioStatus({ dirty, hasDraft, isPublished }) {
  if (dirty) return { label: "Unsaved changes", tone: "warn" };
  if (!isPublished) return { label: "Not published", tone: "neutral" };
  if (hasDraft) return { label: "Draft not published yet", tone: "info" };
  return { label: "Live", tone: "good" };
}
