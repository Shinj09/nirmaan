import { describe, expect, it } from "vitest";
import { moveAt, previewUrl, reorderSections, sectionKeys, studioError, studioStatus, versionWhen } from "./websiteStudio.js";

describe("studioError", () => {
  it("says when the server does not have drafts yet", () => {
    for (const code of ["PGRST202", "PGRST205", "42703", "42883"]) {
      expect(studioError({ code, message: "x" })).toBe("Drafts and version history are not set up on this server yet.");
    }
  });
  it("turns permission errors into a plain sentence but keeps our own messages", () => {
    expect(studioError({ code: "42501", message: "permission denied for function publish_website" })).toBe("Only the owner or an admin can do this.");
    expect(studioError({ code: "42501", message: "Only the owner or an admin can share a preview." })).toBe("Only the owner or an admin can share a preview.");
    expect(studioError({ code: "22023", message: "Make your website first." })).toBe("Make your website first.");
  });
  it("hides other errors behind the fallback", () => {
    expect(studioError({ code: "XX000", message: "internal" }, "Could not save.")).toBe("Could not save.");
    expect(studioError(null)).toBe("");
  });
});

describe("previewUrl", () => {
  it("builds the link only when there is a code", () => {
    expect(previewUrl("https://example.test/", "ab12")).toBe("https://example.test/preview/ab12");
    expect(previewUrl("https://example.test", null)).toBe("");
  });
});

describe("section order", () => {
  it("gives every section its own key", () => {
    const keys = sectionKeys(20);
    expect(new Set(keys).size).toBe(20);
  });
  it("reorders sections to match dragged keys", () => {
    expect(reorderSections(["hero", "about", "contact"], ["a", "b", "c"], ["b", "a", "c"])).toEqual(["about", "hero", "contact"]);
  });
  it("refuses keys that do not match", () => {
    expect(reorderSections(["hero", "about"], ["a", "b"], ["a", "x"])).toBeNull();
    expect(reorderSections(["hero", "about"], ["a", "b"], ["a", "a"])).toBeNull();
    expect(reorderSections(["hero", "about"], ["a", "b"], ["a"])).toBeNull();
  });
  it("moves one step up or down, never past the ends", () => {
    expect(moveAt(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveAt(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    const list = ["a", "b"];
    expect(moveAt(list, 0, -1)).toBe(list);
    expect(moveAt(list, 1, 1)).toBe(list);
  });
});

describe("versionWhen", () => {
  it("shows a Nepali date and a 24-hour time", () => {
    expect(versionWhen("2026-12-22T08:30:00Z")).toMatch(/^\d{1,2} [A-Z][a-z]+ 20\d\d, \d\d:\d\d$/);
  });
  it("is empty for a missing date", () => {
    expect(versionWhen(null)).toBe("");
    expect(versionWhen("not a date")).toBe("");
  });
});

describe("studioStatus", () => {
  it("puts unsaved changes first, then drafts, then live", () => {
    expect(studioStatus({ dirty: true, hasDraft: true, isPublished: true }).label).toBe("Unsaved changes");
    expect(studioStatus({ dirty: false, hasDraft: true, isPublished: true }).label).toBe("Draft not published yet");
    expect(studioStatus({ dirty: false, hasDraft: false, isPublished: true }).label).toBe("Live");
    expect(studioStatus({ dirty: false, hasDraft: true, isPublished: false }).label).toBe("Not published");
  });
});
