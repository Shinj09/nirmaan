import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { byRoll, classOrder } from "./people.js";

/** Loads a school's classes, subjects, teachers and students (shared by the Classes and Marks pages). */
export function useSchool(business) {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [people, setPeople] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!business) return;
    const id = business.id;
    const [c, s, p] = await Promise.all([
      supabase.from("classes").select("id, name, section, class_teacher_id").eq("business_id", id).limit(200),
      supabase.from("subjects").select("id, class_id, name, teacher_id").eq("business_id", id).limit(2000),
      supabase.from("people").select("id, kind, full_name, position, class_name, section, roll_no, user_id")
        .eq("business_id", id).eq("active", true).limit(3000),
    ]);
    const failed = c.error || s.error || p.error;
    setError(failed ? "Could not load your school: " + failed.message : "");
    if (!failed) {
      setClasses(c.data.sort((a, b) => classOrder(a.name, b.name) || a.section.localeCompare(b.section)));
      setSubjects(s.data.sort((a, b) => a.name.localeCompare(b.name)));
      setPeople(p.data);
    }
    setLoading(false);
  }, [business]);
  useEffect(() => {
    reload();
  }, [reload]);

  const teachers = useMemo(() => people.filter((p) => p.kind === "staff").sort((a, b) => a.full_name.localeCompare(b.full_name)), [people]);
  const studentsOf = useCallback(
    (c) => (c ? people.filter((p) => p.kind === "student" && p.class_name === c.name && p.section === c.section).sort(byRoll) : []),
    [people],
  );
  const subjectsOf = useCallback((c) => (c ? subjects.filter((s) => s.class_id === c.id) : []), [subjects]);
  const nameOf = useCallback((pid) => people.find((p) => p.id === pid)?.full_name ?? "", [people]);

  return { classes, subjects, people, teachers, studentsOf, subjectsOf, nameOf, error, loading, reload };
}
