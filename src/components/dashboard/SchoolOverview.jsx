import { PageSkeleton } from "../ui/Skeleton.jsx";
import { useEffect, useState } from "react";
import { useWhileShown } from "../../contexts/ShellContext.js";
import { unlessSame } from "../../lib/same.js";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowUpRight, BookOpen, CalendarCheck, Check, ClipboardCheck, ExternalLink, GraduationCap, Palette, UserPlus, UserRound, UserX,
} from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { localDay } from "../../lib/people.js";
import { classLabel } from "../../lib/school.js";
import { schoolToday } from "../../lib/schoolOverview.js";
import { formatBS } from "../../lib/bsDate.js";
import { CountUp, HoverCard, Item, Stagger } from "../ui/motion.jsx";
import { Card } from "../ui/Card.jsx";

// The Overview page for schools: who is in today, which classes still need attendance,
// recent marks, and what is left to set up. Teachers see it too, without the admin-only links.

function Kpi({ icon: Icon, tone, label, value, caption, suffix = "" }) {
  return (
    <HoverCard className="h-full">
      <Card className="h-full">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <span className={"grid h-10 w-10 place-items-center rounded-xl " + tone}><Icon className="h-5 w-5" aria-hidden="true" /></span>
        </div>
        <p className="mt-4 text-3xl font-bold tracking-tight">
          {value === null ? "–" : <CountUp value={value} format={(n) => Math.round(n) + suffix} />}
        </p>
        <p className="mt-1 text-sm text-slate-500">{caption}</p>
      </Card>
    </HoverCard>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function SchoolOverview({ business, role }) {
  const isAdmin = role === "owner" || role === "admin";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const whileShown = useWhileShown();

  useEffect(() => {
    let live = true;
    async function load() {
      const id = business.id;
      const [people, attendance, classes, subjects, recent, site] = await Promise.all([
        supabase.from("people").select("id, kind, full_name, class_name, section, roll_no").eq("business_id", id).eq("active", true).limit(3000),
        supabase.from("attendance").select("person_id, status").eq("business_id", id).eq("day", localDay()).limit(5000),
        supabase.from("classes").select("id", { count: "exact", head: true }).eq("business_id", id),
        supabase.from("subjects").select("id, name, class_id").eq("business_id", id).limit(2000),
        supabase.from("assessments").select("id, kind, title, full_marks, held_on, subject_id").eq("business_id", id)
          .order("held_on", { ascending: false }).order("created_at", { ascending: false }).limit(5),
        supabase.from("websites").select("is_published").eq("business_id", id).maybeSingle(),
      ]);
      const failed = [people, attendance, classes, subjects, recent].find((r) => r.error);
      if (failed) return live && setError("Could not load your school: " + failed.error.message);
      const ids = recent.data.map((a) => a.id);
      const marks = ids.length
        ? await supabase.from("marks").select("assessment_id, score, absent").in("assessment_id", ids).limit(15000)
        : { data: [] };
      const classRows = ids.length ? await supabase.from("classes").select("id, name, section").eq("business_id", id).limit(200) : { data: [] };
      if (!live) return;
      setData(unlessSame({
        people: people.data, attendance: attendance.data, classCount: classes.count ?? 0, subjects: subjects.data,
        recent: recent.data, marks: marks.data ?? [], classRows: classRows.data ?? [], published: !!site.data?.is_published,
      }));
    }
    load();
    const stop = whileShown(load);
    return () => {
      live = false;
      stop();
    };
  }, [business.id, whileShown]);

  if (error) return <p className="p-6 text-sm text-red-600" role="alert">{error}</p>;
  if (!data) return <PageSkeleton />;

  const t = schoolToday(data.people, data.attendance);
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const classById = new Map(data.classRows.map((c) => [c.id, c]));
  const recent = data.recent.map((a) => {
    const ms = data.marks.filter((m) => m.assessment_id === a.id);
    const scored = ms.filter((m) => !m.absent);
    const avg = scored.length ? Math.round((scored.reduce((s, m) => s + Number(m.score), 0) / scored.length / Number(a.full_marks)) * 100) : null;
    const subject = subjectById.get(a.subject_id);
    const cls = subject && classById.get(subject.class_id);
    return { ...a, entered: ms.length, avg, subject: subject?.name ?? "", cls: cls ? classLabel(cls) : "" };
  });

  const steps = [
    { done: t.students > 0, label: "Add your students", to: "/people", admin: true },
    { done: data.classCount > 0, label: "Set up classes", to: "/classes", admin: true },
    { done: data.subjects.length > 0, label: "Add subjects and teachers", to: "/classes", admin: true },
    { done: t.marked > 0, label: "Take today's attendance", to: "/attendance" },
    { done: data.recent.length > 0, label: "Enter your first marks", to: "/marks" },
    { done: data.published, label: "Publish your school website", to: "/settings", admin: true },
  ].filter((s) => isAdmin || !s.admin);
  const doneCount = steps.filter((s) => s.done).length;

  const actions = [
    { to: "/attendance", icon: CalendarCheck, title: "Take attendance", text: "Tap P, A, L or Lv" },
    { to: "/marks", icon: ClipboardCheck, title: "Enter marks", text: "Homework, tests, exams" },
    ...(isAdmin
      ? [
          { to: "/people", icon: UserPlus, title: "Add a student or teacher", text: "Class, roll no., guardian" },
          { to: "/editor", icon: Palette, title: "Edit your website", text: "Admissions, notices, photos" },
        ]
      : [{ to: "/classes", icon: BookOpen, title: "See classes", text: "Subjects and teachers" }]),
  ];
  const dateText = [new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), formatBS(localDay())].filter(Boolean).join(" · ");

  return (
    <Stagger className="mx-auto max-w-6xl space-y-6 p-6 pb-28">
      <Item className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-600">{greeting()} · {dateText}</p>
          <h1 className="text-3xl font-bold tracking-tight">{business.name}</h1>
        </div>
        {data.published && (
          <a href={"/s/" + business.slug} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-sage-300 bg-white px-4 text-sm font-medium hover:bg-sage-100">
            View school website <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </Item>

      <Item className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={GraduationCap} tone="bg-forest-900/10 text-forest-800" label="Students" value={t.students}
          caption={`${t.classes.length} class${t.classes.length === 1 ? "" : "es"}`} />
        <Kpi icon={UserRound} tone="bg-amber-100 text-amber-700" label="Teachers and staff" value={t.staff} caption="Active on the People page" />
        <Kpi icon={CalendarCheck} tone="bg-green-100 text-green-700" label="Present today" value={t.presentRate} suffix="%"
          caption={t.marked ? `${t.present} of ${t.marked} students marked` : "No attendance taken yet today"} />
        <Kpi icon={UserX} tone="bg-red-100 text-red-700" label="Absent today" value={t.marked ? t.absentList.length : null}
          caption={t.marked ? `${t.onLeave} on leave` : "Waiting for attendance"} />
      </Item>

      <div className="grid gap-6 lg:grid-cols-3">
        <Item className="lg:col-span-2">
          <Card className="h-full">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Today's attendance by class</h2>
                <p className="text-sm text-slate-500">{t.classesDone} of {t.classes.length} classes done</p>
              </div>
              <Link to="/attendance" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-forest-700 hover:underline">
                Take attendance <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {t.classes.length === 0 ? (
              <p className="mt-6 text-sm text-slate-600">No students yet. {isAdmin ? "Add them on the People page." : "Ask the owner to add them."}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {t.classes.map((c) => (
                  <li key={c.key} className="grid grid-cols-[6rem_1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate font-medium">{c.label}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-sage-200" role="img"
                      aria-label={`${c.label}: ${c.present} present, ${c.absent} absent, ${c.total - c.marked} not marked`}>
                      <motion.div className="h-full rounded-full bg-green-600" initial={{ width: 0 }}
                        animate={{ width: (c.total ? (c.present / c.total) * 100 : 0) + "%" }} transition={{ duration: 0.6, ease: "easeOut" }} />
                    </div>
                    <span className={"text-right text-xs font-semibold " + (c.marked < c.total ? "text-amber-700" : "text-slate-600")}>
                      {c.marked === 0 ? "Not taken" : c.marked < c.total ? `${c.total - c.marked} left` : `${c.present}/${c.total} in`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Item>

        <Item>
          <Card className="h-full">
            <h2 className="font-semibold">Absent today</h2>
            {!t.marked ? (
              <p className="mt-4 text-sm text-slate-600">Nobody has taken attendance yet today.</p>
            ) : t.absentList.length === 0 ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-green-700"><Check className="h-4 w-4" aria-hidden="true" /> Everyone marked so far is here.</p>
            ) : (
              <ul className="mt-3 divide-y divide-sage-200">
                {t.absentList.slice(0, 8).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="truncate font-medium">{p.full_name}</span>
                    <span className="shrink-0 text-xs text-slate-500">{p.classLabel}</span>
                  </li>
                ))}
                {t.absentList.length > 8 && <li className="pt-2 text-sm text-slate-500">and {t.absentList.length - 8} more</li>}
              </ul>
            )}
          </Card>
        </Item>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Item className="lg:col-span-2">
          <Card className="h-full">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Latest homework, tests and exams</h2>
              <Link to="/marks" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-forest-700 hover:underline">
                Marks <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">Nothing yet. Add an exam on the Marks page.</p>
            ) : (
              <ul className="mt-2 divide-y divide-sage-200">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{a.title}</p>
                      <p className="text-xs text-slate-500">{[a.cls, a.subject, a.held_on].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold">{a.avg === null ? "–" : a.avg + "%"}</p>
                      <p className="text-xs text-slate-500">{a.entered} marked</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Item>

        <Item>
          <Card className="h-full">
            {doneCount < steps.length ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Get your school set up</h2>
                  <span className="text-xs font-semibold text-slate-600">{doneCount} of {steps.length}</span>
                </div>
                <ul className="mt-3 space-y-1">
                  {steps.map((s) => (
                    <li key={s.label}>
                      <Link to={s.to} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-sage-100">
                        <span className={"grid h-6 w-6 shrink-0 place-items-center rounded-full border " + (s.done ? "border-forest-700 bg-forest-700 text-white" : "border-sage-300")}>
                          {s.done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                        <span className={s.done ? "text-slate-500 line-through" : "font-medium"}>{s.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <h2 className="font-semibold">Quick actions</h2>
                <div className="mt-3 grid gap-2">
                  {actions.map((a) => (
                    <Link key={a.to} to={a.to} className="flex items-center gap-3 rounded-2xl border border-sage-200 bg-cream p-3 hover:border-forest-700/40">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest-900 text-white"><a.icon className="h-5 w-5" aria-hidden="true" /></span>
                      <span>
                        <span className="block text-sm font-semibold">{a.title}</span>
                        <span className="block text-xs text-slate-500">{a.text}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </Card>
        </Item>
      </div>
    </Stagger>
  );
}
