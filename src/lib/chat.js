import { localDay } from "./people.js";

// Small rules for the chat screens. The database checks all of them again (migration 0018);
// these only decide what the screens offer.

export const MAX_MESSAGE = 2000;
export const DELETE_WINDOW_MS = 10 * 60 * 1000;
/** Longest side of a chat photo after it is shrunk on the phone or computer. */
export const CHAT_PHOTO_SIZE = 1600;

/**
 * @typedef {{ id: string, thread_id: string, sender_id: string | null, sender_name: string, sender_role: string,
 *   sender_kind: "school" | "guardian", body: string, photo_path: string | null, created_at: string,
 *   deleted_at: string | null, hidden_at: string | null }} ChatMessage
 */

/** The columns every chat screen loads. */
export const MESSAGE_COLUMNS = "id, thread_id, sender_id, sender_name, sender_role, sender_kind, body, photo_path, created_at, deleted_at, hidden_at";

/** "99+" for big numbers, "" for none. */
export function badgeText(n) {
  const count = Number(n) || 0;
  if (count <= 0) return "";
  return count > 99 ? "99+" : String(count);
}

/**
 * Checks a message before sending. A photo alone is fine.
 * @returns {{ value: string } | { error: string }}
 */
export function cleanMessage(text, hasPhoto = false) {
  const value = String(text ?? "").trim();
  if (!value && !hasPhoto) return { error: "Write a message or add a photo." };
  if (value.length > MAX_MESSAGE) return { error: `A message can have up to ${MAX_MESSAGE} letters. This one has ${value.length}.` };
  return { value };
}

/** The sender can delete their own message for 10 minutes, unless the school has hidden it. */
export function canDeleteMessage(message, userId, now = Date.now()) {
  if (!message || !userId || message.sender_id !== userId) return false;
  if (message.deleted_at || message.hidden_at) return false;
  return now - Date.parse(message.created_at) < DELETE_WINDOW_MS;
}

/** Minutes left to delete (rounded up, never more than 10), for the button's hint. 0 when it can no longer be deleted. */
export function minutesLeftToDelete(message, now = Date.now()) {
  const age = Math.max(0, now - Date.parse(message.created_at)); // a clock a little behind the server's must not show "11 min"
  const left = DELETE_WINDOW_MS - age;
  return left > 0 ? Math.min(DELETE_WINDOW_MS / 60000, Math.ceil(left / 60000)) : 0;
}

/**
 * Adds a new or changed message to the list (live updates can repeat), oldest first.
 * @param {ChatMessage[]} list
 * @param {ChatMessage} message
 */
export function mergeMessage(list, message) {
  const others = list.filter((m) => m.id !== message.id);
  const merged = [...others, message];
  return merged.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));
}

/**
 * Splits messages (oldest first) by local day for the date lines between them.
 * @param {ChatMessage[]} messages
 * @returns {{ day: string, items: ChatMessage[] }[]}
 */
export function groupByDay(messages) {
  /** @type {{ day: string, items: ChatMessage[] }[]} */
  const groups = [];
  for (const m of messages) {
    const day = localDay(new Date(m.created_at));
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(m);
    else groups.push({ day, items: [m] });
  }
  return groups;
}

/** "14:05" in the viewer's own time. */
export function timeLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

/** "Test Mother · Mother", "Ms Rai · Class teacher", or just the name. */
export function senderLabel(message) {
  return [message.sender_name || "Someone", message.sender_role].filter(Boolean).join(" · ");
}

/**
 * The inbox's rows in three groups for the list on the left.
 * @param {{ kind: string }[]} rows
 */
export function inboxSections(rows) {
  return {
    staff: rows.filter((r) => r.kind === "staff"),
    classes: rows.filter((r) => r.kind === "class"),
    families: rows.filter((r) => r.kind === "family"),
  };
}

/** A friendly message for a failed database call. The database's own messages are already written for people. */
export function chatError(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return "";
  if (["42501", "22023", "54000"].includes(error.code) && error.message) return error.message;
  if (error.code === "PGRST202" || error.code === "PGRST205") return "Messages are not set up on this server yet.";
  return fallback + (error.message ? " (" + error.message + ")" : "");
}
