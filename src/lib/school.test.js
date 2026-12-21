import { describe, it, expect } from "vitest";
import { cleanAssessment, gradeFor, readScore, reportCard, teachingOf, usualSubjects, withRanks } from "./school.js";

describe("what a teacher teaches", () => {
  const classes = [{ id: "c5", class_teacher_id: "t1" }, { id: "c6", class_teacher_id: null }, { id: "c7", class_teacher_id: null }];
  const subjects = [
    { id: "s5m", class_id: "c5", teacher_id: "t2" },
    { id: "s5n", class_id: "c5", teacher_id: null },
    { id: "s6m", class_id: "c6", teacher_id: "t1" },
    { id: "s6n", class_id: "c6", teacher_id: "t2" },
  ];
  it("covers their own subjects and every subject of the class they lead", () => {
    const t = teachingOf({ id: "t1" }, classes, subjects);
    expect([...t.subjectIds].sort()).toEqual(["s5m", "s5n", "s6m"]);
    expect([...t.classIds].sort()).toEqual(["c5", "c6"]);
  });
  it("gives nothing to a teacher whose login is not linked", () => {
    const t = teachingOf(null, classes, subjects);
    expect(t.subjectIds.size + t.classIds.size).toBe(0);
  });
});

describe("school marks", () => {
  it("uses the Nepal letter grade bands", () => {
    expect(gradeFor(100).grade).toBe("A+");
    expect(gradeFor(90).grade).toBe("A+");
    expect(gradeFor(89.9).grade).toBe("A");
    expect(gradeFor(60).point).toBe(2.8);
    expect(gradeFor(35).grade).toBe("D");
    expect(gradeFor(34.9).grade).toBe("NG");
    expect(gradeFor(0).point).toBe(0);
    expect(gradeFor(NaN)).toBeNull();
  });

  it("reads typed scores", () => {
    expect(readScore("42.5", 50)).toEqual({ score: 42.5 });
    expect(readScore(" A ", 50)).toEqual({ absent: true });
    expect(readScore("", 50)).toEqual({ empty: true });
    expect(readScore("51", 50).error).toMatch(/full marks/);
    expect(readScore("-3", 50).error).toBeTruthy();
    expect(readScore("4.567", 50).error).toBeTruthy();
  });

  it("checks a new exam", () => {
    const ok = cleanAssessment({ kind: "exam", title: " First terminal ", full_marks: "100", held_on: "2026-12-21", term: "First term" });
    expect(ok.value).toMatchObject({ title: "First terminal", full_marks: 100, kind: "exam" });
    expect(cleanAssessment({ kind: "quiz", title: "x", full_marks: 10, held_on: "2026-12-21" }).error).toBeTruthy();
    expect(cleanAssessment({ kind: "test", title: "x", full_marks: 0, held_on: "2026-12-21" }).error).toBeTruthy();
    expect(cleanAssessment({ kind: "test", title: "", full_marks: 10, held_on: "2026-12-21" }).error).toBeTruthy();
  });

  it("suggests subjects by grade", () => {
    expect(usualSubjects("Grade 9")).toContain("Optional Maths");
    expect(usualSubjects("Nursery")).toContain("Rhymes and stories");
  });

  it("builds a report card from exams of one term", () => {
    const students = [{ id: "s1" }, { id: "s2" }, { id: "s3" }];
    const subjects = [{ id: "m", name: "Maths" }, { id: "e", name: "English" }];
    const assessments = [
      { id: "a1", subject_id: "m", kind: "exam", term: "First term", full_marks: 50 },
      { id: "a2", subject_id: "m", kind: "exam", term: "First term", full_marks: 50 },
      { id: "a3", subject_id: "e", kind: "exam", term: "First term", full_marks: 100 },
      { id: "hw", subject_id: "e", kind: "homework", term: "First term", full_marks: 10 },
      { id: "old", subject_id: "e", kind: "exam", term: "Final", full_marks: 100 },
    ];
    const marks = [
      { assessment_id: "a1", person_id: "s1", score: 45 },
      { assessment_id: "a2", person_id: "s1", score: 47 },
      { assessment_id: "a3", person_id: "s1", score: 81 },
      { assessment_id: "hw", person_id: "s1", score: 0 },
      { assessment_id: "old", person_id: "s1", score: 0 },
      { assessment_id: "a1", person_id: "s2", absent: true, score: null },
      { assessment_id: "a3", person_id: "s2", score: 30 },
    ];
    const [one, two, three] = withRanks(reportCard({ students, subjects, assessments, marks, term: "First term" }));
    expect(one.rows[0]).toMatchObject({ score: 92, full: 100, percent: 92 });
    expect(one.rows[0].grade.grade).toBe("A+");
    expect(one.rows[1].grade.grade).toBe("A"); // homework and the other term are left out
    expect(one.gpa).toBe(3.8);
    expect(two.rows[0]).toMatchObject({ score: 0, full: 50 }); // absent counts as 0
    expect(two.notGraded).toEqual(["Maths", "English"]);
    expect(one.rank).toBe(1);
    expect(two.rank).toBe(2);
    expect(three.gpa).toBeNull();
    expect(three.rank).toBeNull();
    expect(three.missing).toBe(2);
  });
});
