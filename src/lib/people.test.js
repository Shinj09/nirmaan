import { describe, expect, it } from "vitest";
import { byRoll, classOrder, cleanPerson, localDay, positionsFor, tally } from "./people.js";

describe("people helpers", () => {
  it("offers job titles that fit the business", () => {
    expect(positionsFor("school")).toContain("Principal");
    expect(positionsFor("beauty salon")).toContain("Stylist");
    expect(positionsFor("beauty salon")).not.toContain("Head chef");
    expect(positionsFor("restaurant")).toContain("Head chef");
  });

  it("sorts classes like a school does", () => {
    expect(["Grade 10", "UKG", "Grade 2", "Nursery", "Club"].sort(classOrder)).toEqual(["Nursery", "UKG", "Grade 2", "Grade 10", "Club"]);
  });

  it("sorts by roll number, then name", () => {
    const list = [{ roll_no: "10", full_name: "A" }, { roll_no: "", full_name: "B" }, { roll_no: "2", full_name: "C" }];
    expect(list.sort(byRoll).map((p) => p.full_name)).toEqual(["C", "A", "B"]);
  });

  it("checks and tidies a student", () => {
    expect(cleanPerson({ full_name: "  " }, "student").error).toBeTruthy();
    expect(cleanPerson({ full_name: "Asha", class_name: "" }, "student").error).toMatch(/class/);
    expect(cleanPerson({ full_name: "Asha", class_name: "Grade 5", guardian_phone: "call" }, "student").error).toMatch(/guardian/);
    const { row } = cleanPerson({ full_name: " Asha  Rai ", class_name: "Grade 5", roll_no: "7", photo_url: "x", position: "Boss" }, "student");
    expect(row).toMatchObject({ full_name: "Asha Rai", class_name: "Grade 5", roll_no: "7", photo_url: null, position: "", kind: "student" });
  });

  it("keeps a teacher's linked login, never a student's", () => {
    const id = "71000000-0000-0000-0000-000000000002";
    expect(cleanPerson({ full_name: "Sita", user_id: id }, "staff").row.user_id).toBe(id);
    expect(cleanPerson({ full_name: "Sita", user_id: "" }, "staff").row.user_id).toBeNull();
    expect(cleanPerson({ full_name: "Sita", user_id: "not-an-id" }, "staff").row.user_id).toBeNull();
    expect(cleanPerson({ full_name: "Asha", class_name: "Grade 5", user_id: id }, "student").row.user_id).toBeNull();
  });

  it("keeps staff fields only for staff", () => {
    const { row } = cleanPerson({ full_name: "Ram", position: "Teacher", guardian_name: "X", joined_on: "2026-04-14" }, "staff");
    expect(row).toMatchObject({ position: "Teacher", guardian_name: "", joined_on: "2026-04-14" });
    expect(cleanPerson({ full_name: "Ram", joined_on: "soon" }, "staff").row.joined_on).toBeNull();
  });

  it("counts attendance and who is not marked yet", () => {
    expect(tally([{ id: "a" }, { id: "b" }, { id: "c" }], { a: "present", b: "absent" })).toEqual({ present: 1, absent: 1, late: 0, leave: 0, notMarked: 1 });
  });

  it("uses the local calendar day", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});
