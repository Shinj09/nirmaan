import { describe, expect, it } from "vitest";
import { attendanceCounts, childCard, cleanGuardianCode, showCode, termsWithMarks } from "./guardian.js";

// Fake marks rows, shaped like the child_marks database function returns them.
const row = (o) => ({ subject_id: "s1", subject_name: "Maths", assessment_id: "a1", kind: "exam", title: "T", term: "First term", held_on: "2026-12-01", full_marks: 50, score: 40, absent: false, ...o });

describe("guardian codes", () => {
  it("cleans typed codes and shows them in two halves", () => {
    expect(cleanGuardianCode("abcde-fghjk")).toBe("ABCDEFGHJK");
    expect(cleanGuardianCode("ABCDE FGHJ0")).toBe(""); // 0 is never used
    expect(showCode("ABCDEFGHJK")).toBe("ABCDE-FGHJK");
  });
});

describe("childCard", () => {
  it("gives the same percent and grade the school sees", () => {
    const card = childCard([
      row({}),
      row({ subject_id: "s2", subject_name: "English", assessment_id: "a2", score: null, absent: true }),
      row({ assessment_id: "a3", kind: "test", score: 5, full_marks: 10 }),
    ]);
    const maths = card.rows.find((r) => r.subject.name === "Maths");
    expect(maths.percent).toBe(80); // the test is not part of the exam card
    expect(maths.grade.grade).toBe("A");
    expect(card.rows.find((r) => r.subject.name === "English").grade.grade).toBe("NG"); // absent counts as 0
    expect(card.notGraded).toEqual(["English"]);
  });

  it("can be limited to one term and leaves out unmarked subjects", () => {
    const card = childCard([row({}), row({ assessment_id: "a9", term: "Second term", score: 10 }), row({ subject_id: "s3", subject_name: "Science", assessment_id: "a4", score: null })], { term: "Second term" });
    expect(card.rows.find((r) => r.subject.name === "Maths").percent).toBe(20);
    expect(card.missing).toBe(1);
  });
});

describe("termsWithMarks and attendanceCounts", () => {
  it("lists terms in school order", () => {
    expect(termsWithMarks([row({ term: "Final" }), row({ term: "First term" }), row({ term: "Unit 2", kind: "test" })], ["First term", "Final"])).toEqual(["First term", "Final"]);
  });
  it("counts each status", () => {
    expect(attendanceCounts([{ status: "present" }, { status: "absent" }, { status: "present" }])).toEqual({ present: 2, absent: 1, late: 0, leave: 0, days: 3 });
  });
});
