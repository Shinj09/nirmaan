import { describe, expect, it } from "vitest";
import { rankCommands, scoreCommand, timeAgo } from "./search.js";

const commands = [
  { label: "Overview", keywords: "home dashboard" },
  { label: "Orders", keywords: "sales cod delivery" },
  { label: "Attendance", keywords: "present absent" },
  { label: "Website editor", keywords: "design colours" },
  { label: "Settings", keywords: "password team" },
];

describe("Ctrl+K search", () => {
  it("shows everything when nothing is typed", () => {
    expect(rankCommands("", commands)).toHaveLength(commands.length);
  });

  it("puts label matches before keyword matches", () => {
    expect(rankCommands("or", commands).map((c) => c.label)).toEqual(["Orders", "Website editor", "Settings"]);
    expect(rankCommands("ed", commands)[0].label).toBe("Website editor");
    expect(rankCommands("password", commands)[0].label).toBe("Settings");
    expect(rankCommands("dashboard", commands)[0].label).toBe("Overview");
  });

  it("ignores case and accents, and matches letters typed in order", () => {
    expect(scoreCommand("ORDERS", commands[1])).toBe(100);
    expect(scoreCommand("órders", commands[1])).toBe(100);
    expect(rankCommands("atnd", commands)[0].label).toBe("Attendance");
    expect(rankCommands("zzz", commands)).toEqual([]);
  });
});

describe("time labels", () => {
  const now = new Date("2026-12-22T12:00:00Z").getTime();
  it("reads naturally", () => {
    expect(timeAgo("2026-12-22T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-12-22T11:55:00Z", now)).toBe("5 min ago");
    expect(timeAgo("2026-12-22T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2026-12-21T10:00:00Z", now)).toBe("yesterday");
    expect(timeAgo("2026-12-18T12:00:00Z", now)).toBe("4 days ago");
    expect(timeAgo("2026-11-02T12:00:00Z", now)).toBe("2 Nov");
    expect(timeAgo("not a date", now)).toBe("");
  });
});
