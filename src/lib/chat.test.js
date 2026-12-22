import { describe, expect, it } from "vitest";
import {
  DELETE_WINDOW_MS, MAX_MESSAGE, badgeText, canDeleteMessage, chatError, cleanMessage, groupByDay, inboxSections,
  mergeMessage, minutesLeftToDelete, senderLabel, timeLabel,
} from "./chat.js";

const T0 = Date.parse("2026-12-22T10:00:00Z");
/**
 * @param {Partial<import("./chat.js").ChatMessage>} [over]
 * @returns {import("./chat.js").ChatMessage}
 */
const msg = (over = {}) => ({
  id: "m1", thread_id: "t1", sender_id: "u1", sender_name: "Test Mother", sender_role: "Mother", sender_kind: "guardian",
  body: "Hello", photo_path: null, created_at: new Date(T0).toISOString(), deleted_at: null, hidden_at: null, ...over,
});

describe("badgeText", () => {
  it("shows nothing for zero and caps big numbers", () => {
    expect(badgeText(0)).toBe("");
    expect(badgeText(undefined)).toBe("");
    expect(badgeText(7)).toBe("7");
    expect(badgeText(99)).toBe("99");
    expect(badgeText(100)).toBe("99+");
  });
});

describe("cleanMessage", () => {
  it("trims and needs words or a photo", () => {
    expect(cleanMessage("  hi  ")).toEqual({ value: "hi" });
    expect(cleanMessage("   ")).toHaveProperty("error");
    expect(cleanMessage("", true)).toEqual({ value: "" });
  });
  it("refuses messages longer than the database allows", () => {
    expect(cleanMessage("a".repeat(MAX_MESSAGE))).toEqual({ value: "a".repeat(MAX_MESSAGE) });
    expect(cleanMessage("a".repeat(MAX_MESSAGE + 1))).toHaveProperty("error");
  });
});

describe("canDeleteMessage", () => {
  it("lets the sender delete for 10 minutes only", () => {
    expect(canDeleteMessage(msg(), "u1", T0 + 60_000)).toBe(true);
    expect(canDeleteMessage(msg(), "u1", T0 + DELETE_WINDOW_MS - 1)).toBe(true);
    expect(canDeleteMessage(msg(), "u1", T0 + DELETE_WINDOW_MS)).toBe(false);
  });
  it("never for someone else's, a deleted or a hidden message", () => {
    expect(canDeleteMessage(msg(), "u2", T0)).toBe(false);
    expect(canDeleteMessage(msg(), null, T0)).toBe(false);
    expect(canDeleteMessage(msg({ deleted_at: "2026-12-22T10:01:00Z" }), "u1", T0)).toBe(false);
    expect(canDeleteMessage(msg({ hidden_at: "2026-12-22T10:01:00Z" }), "u1", T0)).toBe(false);
  });
  it("counts the minutes left, rounded up", () => {
    expect(minutesLeftToDelete(msg(), T0)).toBe(10);
    expect(minutesLeftToDelete(msg(), T0 + 9.5 * 60_000)).toBe(1);
    expect(minutesLeftToDelete(msg(), T0 + DELETE_WINDOW_MS)).toBe(0);
    // The screen's clock is behind the server's: still at most 10.
    expect(minutesLeftToDelete(msg(), T0 - 90_000)).toBe(10);
  });
});

describe("mergeMessage", () => {
  it("adds new messages in time order and replaces repeated ones", () => {
    const a = msg({ id: "a", created_at: "2026-12-22T10:00:00Z" });
    const b = msg({ id: "b", created_at: "2026-12-22T10:05:00Z" });
    let list = mergeMessage([], b);
    list = mergeMessage(list, a);
    expect(list.map((m) => m.id)).toEqual(["a", "b"]);
    list = mergeMessage(list, { ...a, body: "", deleted_at: "2026-12-22T10:06:00Z" });
    expect(list).toHaveLength(2);
    expect(list[0].deleted_at).not.toBeNull();
  });
});

describe("groupByDay", () => {
  it("starts a new group on each local day", () => {
    const groups = groupByDay([
      msg({ id: "a", created_at: new Date(2026, 11, 21, 9, 0).toISOString() }),
      msg({ id: "b", created_at: new Date(2026, 11, 21, 18, 0).toISOString() }),
      msg({ id: "c", created_at: new Date(2026, 11, 22, 7, 30).toISOString() }),
    ]);
    expect(groups.map((g) => [g.day, g.items.length])).toEqual([["2026-12-21", 2], ["2026-12-22", 1]]);
  });
});

describe("labels", () => {
  it("formats time and sender", () => {
    expect(timeLabel(new Date(2026, 11, 22, 7, 5).toISOString())).toBe("07:05");
    expect(timeLabel("not a date")).toBe("");
    expect(senderLabel(msg())).toBe("Test Mother · Mother");
    expect(senderLabel(msg({ sender_role: "" }))).toBe("Test Mother");
  });
  it("splits the inbox into staff room, classes and parents", () => {
    const s = inboxSections([{ kind: "class" }, { kind: "staff" }, { kind: "family" }, { kind: "class" }]);
    expect([s.staff.length, s.classes.length, s.families.length]).toEqual([1, 2, 1]);
  });
  it("passes on the database's own words for refused actions", () => {
    expect(chatError({ code: "54000", message: "You are sending messages too fast. Please wait a minute." })).toMatch(/too fast/);
    expect(chatError({ code: "PGRST202", message: "x" })).toMatch(/not set up/);
    expect(chatError(null)).toBe("");
  });
});
