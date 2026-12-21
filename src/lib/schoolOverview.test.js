import { describe, it, expect } from "vitest";
import { schoolToday } from "./schoolOverview.js";

const people = [
  { id: "t1", kind: "staff", full_name: "Teacher" },
  { id: "a", kind: "student", full_name: "A", class_name: "Grade 5", section: "A" },
  { id: "b", kind: "student", full_name: "B", class_name: "Grade 5", section: "A" },
  { id: "c", kind: "student", full_name: "C", class_name: "UKG", section: "" },
  { id: "d", kind: "student", full_name: "D", class_name: "", section: "" },
];

describe("school overview", () => {
  it("counts today's attendance by class", () => {
    const t = schoolToday(people, [
      { person_id: "a", status: "present" },
      { person_id: "b", status: "absent" },
      { person_id: "c", status: "late" },
      { person_id: "t1", status: "present" },
    ]);
    expect(t.students).toBe(4);
    expect(t.staff).toBe(1);
    expect(t.marked).toBe(3); // staff attendance is not counted here
    expect(t.present).toBe(2); // late counts as present
    expect(t.presentRate).toBe(67);
    expect(t.absentList.map((p) => p.full_name)).toEqual(["B"]);
    expect(t.absentList[0].classLabel).toBe("Grade 5 A");
    expect(t.classes.map((c) => c.label)).toEqual(["UKG", "Grade 5 A", "No class"]);
    expect(t.classesDone).toBe(2);
  });

  it("has no rate before anyone is marked", () => {
    const t = schoolToday(people, [{ person_id: "a", status: "leave" }]);
    expect(t.presentRate).toBe(0);
    expect(t.onLeave).toBe(1);
    expect(schoolToday(people, []).presentRate).toBeNull();
  });
});
