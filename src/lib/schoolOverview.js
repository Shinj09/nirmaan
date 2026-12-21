import { classOrder } from "./people.js";
import { classKey, classLabel } from "./school.js";

/**
 * Today's numbers for the school Overview. Late counts as present; leave is counted on its own.
 * Classes come from the students themselves (class + section), so they show even before the
 * Classes page is set up.
 * @param {any[]} people active people of the school
 * @param {{person_id:string, status:string}[]} attendance today's marks
 */
export function schoolToday(people, attendance) {
  const status = new Map(attendance.map((a) => [a.person_id, a.status]));
  const students = people.filter((p) => p.kind === "student");
  const groups = new Map();
  let marked = 0;
  let present = 0;
  let onLeave = 0;
  const absentList = [];
  for (const s of students) {
    const key = classKey(s.class_name || "No class", s.section);
    const label = classLabel({ name: s.class_name || "No class", section: s.section });
    const g = groups.get(key) ?? { key, label, name: s.class_name || "No class", section: s.section ?? "", total: 0, marked: 0, present: 0, absent: 0 };
    g.total += 1;
    const st = status.get(s.id);
    if (st) {
      g.marked += 1;
      marked += 1;
      if (st === "present" || st === "late") {
        g.present += 1;
        present += 1;
      } else if (st === "absent") {
        g.absent += 1;
        absentList.push({ ...s, classLabel: label });
      } else if (st === "leave") onLeave += 1;
    }
    groups.set(key, g);
  }
  const classes = [...groups.values()].sort((a, b) => classOrder(a.name, b.name) || a.section.localeCompare(b.section));
  return {
    students: students.length,
    staff: people.length - students.length,
    marked,
    present,
    onLeave,
    presentRate: marked ? Math.round((present / marked) * 100) : null,
    absentList,
    classes,
    classesDone: classes.filter((c) => c.total > 0 && c.marked === c.total).length,
  };
}
