import { callAssistant } from "./assistantApi.js";
import { supabase } from "./supabase.js";
import { plainName } from "./schoolPhotos.js";
import { prepareImageForAi, validateImageFile } from "../utils/imageUpload.js";

const NOT_FOUND = {
  students: "I could not find a list of students in this photo.",
  staff: "I could not find a list of teachers in this photo.",
  marks: "I could not find a list of marks in this photo.",
  attendance: "I could not find an attendance register in this photo.",
};

/**
 * Sends one photo of a list to be read. The photo is not stored, and the school's own list is never sent.
 * @param {string} businessId @param {"students"|"staff"|"marks"|"attendance"} list @param {File} file @param {string} [wanted]
 * @returns {Promise<{ page?: any, error?: string }>}
 */
export async function readList(businessId, list, file, wanted = "") {
  const problem = validateImageFile(file);
  if (problem) return { error: problem };
  let photo;
  try {
    // Handwriting needs a sharp photo.
    photo = await prepareImageForAi(file, 1600);
    if (photo.data.length > 900_000) photo = await prepareImageForAi(file, 1100);
  } catch {
    return { error: "I could not open this photo. Please try another one." };
  }
  const { data, error } = await callAssistant({ business_id: businessId, mode: "list", list, photo, wanted });
  if (error) return { error };
  const page = data?.page;
  if (!page?.isList) return { error: NOT_FOUND[list] + " Lay the page flat, in good light, and take the photo from straight above." };
  if (!page.rows.length) return { error: list === "marks" ? "I found marks, but no column for this subject and test. Use the photo of the right page." : "I found a register, but not this day. Choose the right day, or use the photo of the right page." };
  return { page };
}

/**
 * Saves the ticked lines of a routine: new teachers, classes and subjects first, then who teaches what.
 * Every step skips what is already there, so trying again after a bad connection is safe.
 * @param {string} businessId @param {any[]} rows from checkTeaching @returns {Promise<string>} a problem, or ""
 */
export async function saveTeaching(businessId, rows) {
  const low = (/** @type {string} */ s) => s.trim().toLowerCase();
  const key = (/** @type {any} */ r) => low(r.class_name) + "|" + low(r.section);
  const unique = (/** @type {any[]} */ list, /** @type {(r: any) => string} */ by) => [...new Map(list.map((r) => [by(r), r])).values()];

  const teacherIds = new Map();
  const newTeachers = unique(rows.filter((r) => r.teacher.trim() && !r.teacherId), (r) => plainName(r.teacher));
  if (newTeachers.length) {
    const { data, error } = await supabase.from("people").insert(newTeachers.map((r) => ({
      business_id: businessId, kind: "staff", full_name: r.teacher.replace(/\s+/g, " ").trim().slice(0, 100), position: "Teacher",
    }))).select("id, full_name");
    if (error) return error.message;
    data.forEach((t) => teacherIds.set(plainName(t.full_name), t.id));
  }
  const classIds = new Map(rows.filter((r) => r.cls).map((r) => [key(r), r.cls.id]));
  const newClasses = unique(rows.filter((r) => !r.cls), key);
  if (newClasses.length) {
    const { data, error } = await supabase.from("classes").insert(newClasses.map((r) => ({
      business_id: businessId, name: r.class_name.trim().slice(0, 40), section: r.section.trim().slice(0, 10),
    }))).select("id, name, section");
    if (error) return error.message;
    data.forEach((c) => classIds.set(low(c.name) + "|" + low(c.section), c.id));
  }
  const teacherOf = (/** @type {any} */ r) => r.teacherId ?? teacherIds.get(plainName(r.teacher)) ?? null;
  const newSubjects = unique(rows.filter((r) => !r.found), (r) => key(r) + "|" + low(r.subject));
  if (newSubjects.length) {
    const { error } = await supabase.from("subjects").insert(newSubjects.map((r) => ({
      business_id: businessId, class_id: classIds.get(key(r)), name: r.subject.trim().slice(0, 60), teacher_id: teacherOf(r),
    })));
    if (error) return error.message;
  }
  for (const r of rows.filter((x) => x.found && teacherOf(x) && teacherOf(x) !== x.found.teacher_id)) {
    const { error } = await supabase.from("subjects").update({ teacher_id: teacherOf(r) }).eq("id", r.found.id).eq("business_id", businessId);
    if (error) return error.message;
  }
  return "";
}
