import { describe, it, expect } from "vitest";
import { cleanEvent, cleanNotice, eventsOn, sortNotices } from "./notices.js";

const today = "2026-12-22";
const admin = { isAdmin: true, myClassIds: new Set(), today };
const classTeacher = { isAdmin: false, myClassIds: new Set(["c5"]), today };

describe("notices", () => {
  it("lets admins post anywhere and pin", () => {
    const { value } = cleanNotice({ title: "  School  closed ", body: "Festival", audience: "school", pinned: true }, admin);
    expect(value).toEqual({ audience: "school", class_id: null, title: "School closed", body: "Festival", pinned: true, expires_on: null });
    expect(cleanNotice({ title: "Hi", audience: "class" }, admin).error).toMatch(/class/);
  });

  it("keeps class teachers to their own class, without pins", () => {
    expect(cleanNotice({ title: "Hi", audience: "school" }, classTeacher).error).toMatch(/own class/);
    expect(cleanNotice({ title: "Hi", audience: "class", class_id: "c6" }, classTeacher).error).toMatch(/class teacher of/);
    expect(cleanNotice({ title: "Hi", audience: "class", class_id: "c5", pinned: true }, classTeacher).value.pinned).toBe(false);
  });

  it("checks the title and the 'show until' date", () => {
    expect(cleanNotice({ title: "  " }, admin).error).toBeTruthy();
    expect(cleanNotice({ title: "Hi", expires_on: "2026-12-01" }, admin).error).toMatch(/passed/);
    expect(cleanNotice({ title: "Hi", expires_on: "2026-12-30" }, admin).value.expires_on).toBe("2026-12-30");
  });

  it("puts pinned and newest first, and hides expired ones", () => {
    const list = [
      { id: "old", pinned: false, created_at: "2026-12-01T00:00:00Z", expires_on: "2026-12-10" },
      { id: "new", pinned: false, created_at: "2026-12-20T00:00:00Z", expires_on: null },
      { id: "pin", pinned: true, created_at: "2026-11-01T00:00:00Z", expires_on: null },
    ];
    expect(sortNotices(list, today).map((n) => n.id)).toEqual(["pin", "new"]);
    expect(sortNotices(list, today, true).map((n) => n.id)).toEqual(["pin", "new", "old"]);
  });
});

describe("school calendar", () => {
  it("checks events", () => {
    expect(cleanEvent({ title: "Dashain", starts_on: "2026-10-10" }).value).toMatchObject({ kind: "event", starts_on: "2026-10-10", ends_on: "2026-10-10", class_id: null });
    expect(cleanEvent({ title: "X", starts_on: "2026-10-10", ends_on: "2026-10-01" }).error).toMatch(/before/);
    expect(cleanEvent({ title: "X", starts_on: "2026-01-01", ends_on: "2027-06-01" }).error).toMatch(/one year/);
    expect(cleanEvent({ title: "", starts_on: "2026-10-10" }).error).toBeTruthy();
  });

  it("finds the events on a day", () => {
    const events = [{ id: "a", starts_on: "2026-10-10", ends_on: "2026-10-25" }, { id: "b", starts_on: "2026-10-26", ends_on: "2026-10-26" }];
    expect(eventsOn(events, "2026-10-25").map((e) => e.id)).toEqual(["a"]);
    expect(eventsOn(events, "2026-10-26").map((e) => e.id)).toEqual(["b"]);
  });
});
