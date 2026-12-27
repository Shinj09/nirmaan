import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, LogOut, Megaphone, MessageCircle, Pin, Plus, UserCheck, Wallet } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { STATUSES, localDay } from "../lib/people.js";
import { TERMS, gradeFor } from "../lib/school.js";
import { EVENT_KINDS } from "../lib/notices.js";
import { REDEEM_TEXT, attendanceCounts, childCard, cleanGuardianCode, termsWithMarks } from "../lib/guardian.js";
import { BS_MONTHS, bsMonthDays, formatBS, formatBoth, shiftBSMonth, toBS } from "../lib/bsDate.js";
import { badgeText, chatError } from "../lib/chat.js";
import ChatThread from "../components/chat/ChatThread.jsx";
import { balanceInfo } from "../lib/fees.js";
import AlertsCard from "../components/app/AlertsCard.jsx";
import FeeStatement from "../components/fees/FeeStatement.jsx";
import { LogoMark, LogoWords } from "../components/ui/Logo.jsx";

// /family: parents and guardians see their own child's attendance, marks, notices and calendar,
// and write privately to the class teacher and the school office.
// Everything comes from the child_* and chat database functions, which check the connection first
// (migrations 0017 and 0018), and the child's fee statement from child_fees (migration 0019).
// Guardians are not team members and see nothing else.

const input = "w-full rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";
const card = "rounded-2xl border border-sage-200 bg-white p-4 shadow-sm";
const TABS = [
  { id: "attendance", name: "Attendance", icon: UserCheck },
  { id: "marks", name: "Marks", icon: ClipboardList },
  { id: "notices", name: "Notices", icon: Megaphone },
  { id: "calendar", name: "Calendar", icon: CalendarDays },
  { id: "messages", name: "Messages", icon: MessageCircle },
];

/** ISO day plus n days. */
function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function ConnectChild({ onConnected, onCancel }) {
  const [code, setCode] = useState("");
  const [relation, setRelation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const clean = cleanGuardianCode(code);
    if (!clean) return setError("A code has 10 letters and numbers, like ABCDE-FGHJK.");
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.rpc("redeem_guardian_code", { p_code: clean, p_relation: relation });
    setBusy(false);
    if (err) return setError("Could not connect: " + err.message);
    const r = data?.[0];
    if (r?.status === "ok" || r?.status === "already") return onConnected(r.person_id);
    setError(REDEEM_TEXT[r?.status] ?? REDEEM_TEXT.not_found);
  }

  return (
    <form onSubmit={submit} className={card + " space-y-3"}>
      <div>
        <h2 className="font-semibold">Connect to your child</h2>
        <p className="mt-1 text-sm text-slate-600">Enter the code your child's school gave you. Each code works once.</p>
      </div>
      <label className="block text-sm">Code
        <input className={input + " font-mono uppercase tracking-widest"} value={code} onChange={(e) => setCode(e.target.value)}
          placeholder="ABCDE-FGHJK" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={14} required />
      </label>
      <label className="block text-sm">You are their (optional)
        <input className={input} list="relations" value={relation} maxLength={30} onChange={(e) => setRelation(e.target.value)} placeholder="Mother" />
        <datalist id="relations">{["Mother", "Father", "Grandmother", "Grandfather", "Aunt", "Uncle", "Guardian"].map((r) => <option key={r} value={r} />)}</datalist>
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className="rounded-full bg-forest-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Checking..." : "Connect"}</button>
        {onCancel && <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm text-slate-600 hover:bg-sage-100">Cancel</button>}
      </div>
    </form>
  );
}

function AttendanceTab({ child }) {
  const today = localDay();
  const now = toBS(today);
  const [month, setMonth] = useState(now ? { year: now.year, month: now.month } : null);
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const days = month ? bsMonthDays(month.year, month.month) : null;

  useEffect(() => {
    if (!days) return;
    setRows(null);
    supabase.rpc("child_attendance", { p_person_id: child.person_id, p_from: days[0].iso, p_to: days[days.length - 1].iso })
      .then(({ data, error: e }) => (e ? setError(e.message) : setRows(data ?? [])));
    // days is rebuilt each render; the month and child decide what to load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child.person_id, month?.year, month?.month]);

  if (!month || !days) return <p className="text-sm text-slate-600">Bikram Sambat dates are not available for this month.</p>;
  const byDay = new Map((rows ?? []).map((r) => [r.day, r.status]));
  const counts = attendanceCounts(rows ?? []);
  const style = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
  const blanks = days[0].weekday;

  return (
    <div className={card + " space-y-4"}>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous month" onClick={() => setMonth(shiftBSMonth(month.year, month.month, -1))} className="rounded-full p-2 hover:bg-sage-100"><ChevronLeft className="h-4 w-4" /></button>
        <h2 className="flex-1 text-center font-semibold">{BS_MONTHS[month.month - 1]} {month.year}</h2>
        <button type="button" aria-label="Next month" onClick={() => setMonth(shiftBSMonth(month.year, month.month, 1))} className="rounded-full p-2 hover:bg-sage-100"><ChevronRight className="h-4 w-4" /></button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {rows === null && !error ? <p className="text-sm text-slate-500">Loading...</p> : (
        <>
          <div className="flex flex-wrap gap-2 text-xs">
            {STATUSES.map((s) => <span key={s.id} className="rounded-full bg-sage-100 px-3 py-1">{s.label}: <b>{counts[s.id]}</b></span>)}
            <span className="rounded-full bg-sage-100 px-3 py-1">Days marked: <b>{counts.days}</b></span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label="Attendance this month">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1 font-semibold text-slate-500">{d}</span>)}
            {Array.from({ length: blanks }, (_, i) => <span key={"b" + i} />)}
            {days.map((d) => {
              const s = style[byDay.get(d.iso)];
              return (
                <span key={d.iso} title={formatBoth(d.iso) + (s ? ": " + s.label : "")}
                  className={"flex aspect-square flex-col items-center justify-center rounded-lg " + (s ? s.on : d.iso === today ? "ring-2 ring-forest-700" : "bg-sage-50 text-slate-500")}>
                  <span className="text-sm font-semibold">{d.day}</span>
                  <span className="text-[10px] leading-none">{s ? s.short : ""}</span>
                </span>
              );
            })}
          </div>
          <p className="text-xs text-slate-500">Days with no colour were not marked (holidays, weekends, or not taken yet).</p>
        </>
      )}
    </div>
  );
}

function MarksTab({ child }) {
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");

  useEffect(() => {
    setRows(null);
    supabase.rpc("child_marks", { p_person_id: child.person_id }).then(({ data, error: e }) => (e ? setError(e.message) : setRows(data ?? [])));
  }, [child.person_id]);

  const terms = useMemo(() => termsWithMarks(rows ?? [], TERMS), [rows]);
  const report = useMemo(() => (rows ? childCard(rows, { term }) : null), [rows, term]);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!rows || !report) return <p className="text-sm text-slate-500">Loading...</p>;
  if (rows.length === 0) return <p className={card + " text-sm text-slate-600"}>No marks yet. They appear here once teachers enter them.</p>;
  const graded = report.rows.filter((r) => r.grade);
  const recent = rows.filter((r) => r.kind !== "exam").slice(0, 20);

  return (
    <div className="space-y-4">
      <div className={card + " space-y-3"}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex-1 font-semibold">Exam report</h2>
          <select aria-label="Term" className="rounded-xl border border-sage-300 bg-white px-3 py-1.5 text-sm" value={term} onChange={(e) => setTerm(e.target.value)}>
            <option value="">All terms</option>
            {terms.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        {graded.length === 0 ? <p className="text-sm text-slate-600">No exam marks {term ? "for " + term : "yet"}.</p> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-500"><th className="py-1 pr-2">Subject</th><th className="pr-2">Marks</th><th className="pr-2">%</th><th>Grade</th></tr></thead>
                <tbody>
                  {graded.map((r) => (
                    <tr key={r.subject.id} className="border-t border-sage-100">
                      <td className="py-1.5 pr-2">{r.subject.name}</td>
                      <td className="pr-2">{r.score} / {r.full}</td>
                      <td className="pr-2">{r.percent}</td>
                      <td><b>{r.grade.grade}</b> <span className="text-xs text-slate-500">{r.grade.words}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm">GPA <b>{report.gpa?.toFixed(2)}</b>{report.notGraded.length > 0 && <span className="text-red-700"> · Not graded in {report.notGraded.join(", ")}</span>}</p>
            <p className="text-xs text-slate-500">Nepal letter grades (below 35% is NG). Subjects with no exam marks yet are left out.</p>
          </>
        )}
      </div>
      {recent.length > 0 && (
        <div className={card + " space-y-2"}>
          <h2 className="font-semibold">Recent tests and homework</h2>
          <ul className="divide-y divide-sage-100 text-sm">
            {recent.map((r) => {
              const g = r.score !== null ? gradeFor((Number(r.score) / Number(r.full_marks)) * 100) : null;
              return (
                <li key={r.assessment_id} className="flex flex-wrap items-baseline gap-x-2 py-2">
                  <span className="font-medium">{r.title}</span>
                  <span className="text-xs text-slate-500">{r.subject_name}{r.held_on ? " · " + formatBS(r.held_on) : ""}</span>
                  <span className="ml-auto">{r.absent ? "Absent" : r.score === null ? "Not marked" : <>{Number(r.score)} / {Number(r.full_marks)} {g && <b>({g.grade})</b>}</>}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function NoticesTab({ child }) {
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  useEffect(() => {
    setRows(null);
    supabase.rpc("child_notices", { p_person_id: child.person_id }).then(({ data, error: e }) => (e ? setError(e.message) : setRows(data ?? [])));
  }, [child.person_id]);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!rows) return <p className="text-sm text-slate-500">Loading...</p>;
  if (rows.length === 0) return <p className={card + " text-sm text-slate-600"}>No notices right now.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((n) => (
        <li key={n.id} className={card + " space-y-1"}>
          <div className="flex flex-wrap items-center gap-2">
            {n.pinned && <Pin className="h-4 w-4 text-amber-600" aria-label="Pinned" />}
            <h2 className="flex-1 font-semibold">{n.title}</h2>
            <span className="rounded-full bg-sage-100 px-2 py-0.5 text-xs">{n.audience === "class" ? child.class_name + (child.section ? " " + child.section : "") : "Whole school"}</span>
          </div>
          {n.body && <p className="whitespace-pre-line text-sm text-slate-700">{n.body}</p>}
          <p className="text-xs text-slate-500">{formatBoth(localDay(new Date(n.created_at)))}</p>
        </li>
      ))}
    </ul>
  );
}

function CalendarTab({ child }) {
  const today = localDay();
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  useEffect(() => {
    setRows(null);
    supabase.rpc("child_events", { p_person_id: child.person_id, p_from: today, p_to: addDays(today, 180) })
      .then(({ data, error: e }) => (e ? setError(e.message) : setRows(data ?? [])));
  }, [child.person_id, today]);
  const kinds = Object.fromEntries(EVENT_KINDS.map((k) => [k.id, k]));
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!rows) return <p className="text-sm text-slate-500">Loading...</p>;
  return (
    <div className={card + " space-y-2"}>
      <h2 className="font-semibold">Coming up (next 6 months)</h2>
      {rows.length === 0 ? <p className="text-sm text-slate-600">No holidays, exams or events added yet.</p> : (
        <ul className="divide-y divide-sage-100">
          {rows.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-2 py-2 text-sm">
              <span className={"rounded-full px-2 py-0.5 text-xs " + (kinds[e.kind]?.style ?? "")}>{kinds[e.kind]?.name ?? e.kind}</span>
              <span className="font-medium">{e.title}</span>
              <span className="text-xs text-slate-500">
                {formatBoth(e.starts_on)}{e.ends_on !== e.starts_on ? " to " + formatBS(e.ends_on) : ""}{e.for_class ? " · their class" : ""}
              </span>
              {e.notes && <span className="w-full text-xs text-slate-600">{e.notes}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The guardian's own private conversation with the school about this child. */
function MessagesTab({ child, userId, onRead }) {
  const [threadId, setThreadId] = useState(/** @type {string | null} */ (null));
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    supabase.rpc("open_family_chat", { p_person_id: child.person_id }).then(({ data, error: e }) => {
      if (cancelled) return;
      if (e) setError(chatError(e, "Could not open messages."));
      else setThreadId(data);
    });
    return () => {
      cancelled = true;
    };
  }, [child.person_id]);
  const first = child.full_name.split(" ")[0];
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600">
        Write to {first}'s class teacher and the school office. Only they read this conversation; other parents cannot see it.
        You can delete a message in the first 10 minutes.
      </p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {threadId && (
        <div className="overflow-hidden rounded-2xl border border-sage-200 bg-cream shadow-sm">
          <ChatThread key={threadId} threadId={threadId} userId={userId} canPost onRead={onRead} className="h-[65dvh] min-h-[380px]" />
        </div>
      )}
    </div>
  );
}

/** The child's bills and payments, read only. Hidden until the school has made a bill or recorded a payment. */
function FeesCard({ child }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.rpc("child_fees", { p_person_id: child.person_id }).then(({ data: d, error: e }) => {
      if (live) setData(e ? null : d);
    });
    return () => {
      live = false;
    };
  }, [child.person_id]);
  if (!data || (data.bills.length === 0 && data.payments.length === 0)) return null;
  const info = balanceInfo(data.balance);
  return (
    <section className={card}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-11 w-full items-center gap-3 text-left">
        <Wallet className="h-5 w-5 shrink-0 text-forest-800" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Fees</span>
          <span className={"block text-sm " + (info.tone === "due" ? "font-semibold text-red-700" : "text-slate-600")}>{info.text}</span>
        </span>
        <span className="flex items-center gap-1 text-sm text-slate-600">{open ? "Hide" : "Statement"} <ChevronDown className={"h-4 w-4 transition " + (open ? "rotate-180" : "")} /></span>
      </button>
      {open && (
        <div className="mt-3 border-t border-sage-200 pt-1">
          <FeeStatement bills={data.bills} payments={data.payments} />
          <p className="mt-2 text-xs text-slate-500">Payments show here once the school records them. Ask the school office about anything that looks wrong.</p>
        </div>
      )}
    </section>
  );
}

export default function Family() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [children, setChildren] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");
  const [tab, setTab] = useState("attendance");
  const [adding, setAdding] = useState(false);
  const [unread, setUnread] = useState(/** @type {Record<string, number>} */ ({}));

  const load = useCallback(async (select = "") => {
    const { data, error: e } = await supabase.rpc("my_children");
    if (e) return setError("Could not load: " + e.message);
    setChildren(data ?? []);
    if (select) setPicked(select);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const child = children?.find((c) => c.person_id === picked) ?? children?.[0];

  // Unread messages from the school, per child (checked every 30 seconds and after reading).
  const loadUnread = useCallback(async () => {
    const { data, error: e } = await supabase.rpc("my_family_chats");
    if (e) return;
    /** @type {Record<string, number>} */
    const counts = {};
    for (const r of data ?? []) counts[r.person_id] = (counts[r.person_id] || 0) + r.unread;
    setUnread(counts);
  }, []);
  useEffect(() => {
    loadUnread();
    const timer = setInterval(loadUnread, 30000);
    return () => clearInterval(timer);
  }, [loadUnread]);

  async function logout() {
    await signOut();
    navigate("/login");
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-sage-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <LogoMark className="h-6" />
          <LogoWords className="h-3.5 text-forest-900" />
          <span className="text-sm text-slate-500">Family</span>
          <span className="ml-auto hidden truncate text-xs text-slate-500 sm:inline">{user?.email}</span>
          <button type="button" onClick={logout} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm hover:bg-sage-100">
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {children === null && !error && <p className="text-sm text-slate-500">Loading...</p>}

        {children && children.length === 0 && (
          <>
            <ConnectChild onConnected={(id) => load(id)} />
            <p className="text-center text-xs text-slate-500">
              Not a parent? <Link to="/dashboard" className="underline">Set up your own business instead</Link>.
            </p>
          </>
        )}

        {children && child && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {children.length > 1 ? (
                <select aria-label="Child" className="rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm font-semibold" value={child.person_id} onChange={(e) => setPicked(e.target.value)}>
                  {children.map((c) => <option key={c.person_id} value={c.person_id}>{c.full_name} · {c.school_name}</option>)}
                </select>
              ) : null}
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-xl font-bold">{child.full_name}</h1>
                <p className="text-sm text-slate-600">
                  {[child.class_name + (child.section ? " " + child.section : ""), child.roll_no && "Roll " + child.roll_no, child.school_name].filter(Boolean).join(" · ")}
                </p>
              </div>
              {!adding && (
                <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 rounded-full border border-sage-300 px-3 py-1.5 text-sm hover:bg-sage-100">
                  <Plus className="h-4 w-4" /> Another child
                </button>
              )}
            </div>
            {adding && <ConnectChild onCancel={() => setAdding(false)} onConnected={(id) => { setAdding(false); load(id); }} />}
            <FeesCard key={"fees-" + child.person_id} child={child} />
            <AlertsCard key={"alerts-" + child.business_id} businessId={child.business_id} parent />

            <nav className="grid grid-cols-5 gap-1 rounded-2xl bg-sage-100 p-1" aria-label="Sections">
              {TABS.map((t) => {
                const count = t.id === "messages" ? unread[child.person_id] || 0 : 0;
                return (
                  <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
                    aria-label={count ? `${t.name}, ${count} unread` : undefined}
                    className={"relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-2 text-[11px] sm:flex-row sm:gap-1.5 sm:text-sm " + (tab === t.id ? "bg-white font-semibold shadow-sm" : "text-slate-600")}>
                    <t.icon className="h-4 w-4" /> {t.name}
                    {count > 0 && (
                      <span className="absolute right-1 top-1 rounded-full bg-red-500 px-1.5 text-[10px] font-semibold leading-4 text-white sm:static sm:px-2 sm:text-[11px]">{badgeText(count)}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            {tab === "attendance" && <AttendanceTab key={"attendance-" + child.person_id} child={child} />}
            {tab === "marks" && <MarksTab child={child} />}
            {tab === "notices" && <NoticesTab child={child} />}
            {tab === "calendar" && <CalendarTab child={child} />}
            {tab === "messages" && user && <MessagesTab key={"messages-" + child.person_id} child={child} userId={user.id} onRead={loadUnread} />}
          </>
        )}
        <p className="pt-4 text-center text-xs"><Link to="/delete-account" className="text-slate-600 underline">Delete my account</Link></p>
      </main>
    </div>
  );
}
