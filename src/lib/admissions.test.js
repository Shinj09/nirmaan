import { describe, expect, it } from "vitest";
import { admissionError, ageOn, applyPath, checkApplication, countByStatus, defaultSession, phoneLinks, statusInfo } from "./admissions.js";

const good = { student_name: " Test Child ", class_applied: "Grade 1", guardian_name: "Test Parent", phone: "9800000000" };
const today = "2026-12-22";

describe("checkApplication", () => {
  it("cleans a good form", () => {
    const r = checkApplication(good, { classes: ["Nursery", "Grade 1"], today });
    expect(r.ok).toBe(true);
    expect("value" in r && r.value.student_name).toBe("Test Child");
  });
  it("names the first problem", () => {
    const check = (patch, classes = []) => {
      const r = checkApplication({ ...good, ...patch }, { classes, today });
      return "field" in r ? r.field : "ok";
    };
    expect(check({ student_name: "  " })).toBe("student_name");
    expect(check({ date_of_birth: "2027-01-01" })).toBe("date_of_birth");
    expect(check({ class_applied: "Grade 9" }, ["Grade 1"])).toBe("class_applied");
    expect(check({ class_applied: "Grade 9" })).toBe("ok");
    expect(check({ guardian_name: "" })).toBe("guardian_name");
    expect(check({ phone: "call me" })).toBe("phone");
    expect(check({ email: "not-an-email" })).toBe("email");
    expect(check({ message: "x".repeat(1001) })).toBe("message");
  });
});

describe("ageOn", () => {
  it("counts whole years", () => {
    expect(ageOn("2021-05-01", today)).toBe(5);
    expect(ageOn("2021-12-23", today)).toBe(4);
    expect(ageOn("2021-12-22", today)).toBe(5);
    expect(ageOn("", today)).toBeNull();
    expect(ageOn("2030-01-01", today)).toBeNull();
  });
});

describe("defaultSession", () => {
  it("offers this BS year, or the next one from Falgun", () => {
    expect(defaultSession("2026-12-22")).toBe("2083"); // Poush 2083
    expect(defaultSession("2027-02-20")).toBe("2084"); // Falgun 2083
    expect(defaultSession("bad")).toBe("");
  });
});

describe("small helpers", () => {
  it("builds the public address", () => {
    expect(applyPath("my-school")).toBe("/s/my-school/apply");
  });
  it("counts by status", () => {
    expect(countByStatus([{ status: "new" }, { status: "new" }, { status: "enrolled" }])).toMatchObject({ new: 2, enrolled: 1, declined: 0 });
  });
  it("knows each status", () => {
    expect(statusInfo("waitlisted").name).toBe("Waiting list");
    expect(statusInfo("unknown").id).toBe("new");
  });
  it("words database errors for the office", () => {
    expect(admissionError({ code: "PGRST205", message: "x" })).toBe("Admissions are not set up on this server yet.");
    expect(admissionError({ code: "42501", message: "new row violates row-level security policy" })).toBe("Only the owner or an admin can do this.");
    expect(admissionError({ code: "22023", message: "This child is already enrolled." })).toBe("This child is already enrolled.");
    expect(admissionError({ code: "XX000", message: "internal" }, "Could not save.")).toBe("Could not save.");
    expect(admissionError(null)).toBe("");
  });
  it("makes call and WhatsApp links, assuming Nepal for local mobile numbers", () => {
    expect(phoneLinks("9812345678")).toEqual({ tel: "tel:+9779812345678", whatsapp: "https://wa.me/9779812345678" });
    expect(phoneLinks("+91 98765 43210")).toEqual({ tel: "tel:+919876543210", whatsapp: "https://wa.me/919876543210" });
    expect(phoneLinks("123")).toBeNull();
  });
});
