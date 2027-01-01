import PageHeader from "../components/ui/PageHeader.jsx";
import { ListSkeleton } from "../components/ui/Skeleton.jsx";
import { hasModule } from "../platform/registry.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { unlessSame } from "../lib/same.js";
import { useShell, useShown, useWhileShown } from "../contexts/ShellContext.js";
import { BookOpen, ChevronLeft, Coffee, MessageCircle, Plus, Search, UserRound, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { badgeText, chatError, inboxSections } from "../lib/chat.js";
import ChatThread from "../components/chat/ChatThread.jsx";
import { fieldClass } from "../components/ui/Card.jsx";

// /messages for the school team: the staff room, a chat for each class they teach, and private
// conversations with parents. Who sees what is decided in the database (migration 0018):
//   staff room: everyone in the team; class chat: owner/admins and that class's teachers;
//   parent conversations: that parent, the child's class teacher, and owner/admins only.

/** Asks the app shell to count the red numbers again (after reading). */
function recountBadges() {
  window.dispatchEvent(new Event("nirmaan:recount"));
}

function ThreadButton({ row, active, onOpen }) {
  const Icon = row.kind === "staff" ? Coffee : row.kind === "class" ? BookOpen : UserRound;
  return (
    <button type="button" onClick={onOpen} aria-current={active ? "true" : undefined}
      className={"flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors " + (active ? "bg-forest-900 text-white" : "hover:bg-white/70")}>
      <span className={"grid h-9 w-9 shrink-0 place-items-center rounded-full " + (active ? "bg-white/15" : "bg-sage-100 text-forest-800")}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{row.title}</span>
        <span className={"block truncate text-xs " + (active ? "text-white/75" : "text-slate-500")}>{row.subtitle}</span>
      </span>
      {row.unread > 0 && (
        <span className="rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-semibold text-white" aria-label={row.unread + " unread"}>{badgeText(row.unread)}</span>
      )}
    </button>
  );
}

/** Class teacher or office: pick a connected parent to start a conversation with. */
function ParentPicker({ business, onOpen, onClose }) {
  const [contacts, setContacts] = useState(/** @type {any[] | null} */ (null));
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    supabase.rpc("chat_family_contacts", { p_business_id: business.id }).then(({ data, error: e }) => {
      if (e) setError(chatError(e, "Could not load parents."));
      setContacts(data ?? []);
    });
  }, [business.id]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = contacts ?? [];
    return q ? list.filter((c) => [c.student_name, c.guardian_name, c.class_label, c.relation].join(" ").toLowerCase().includes(q)) : list;
  }, [contacts, query]);

  async function open(c) {
    setBusy(c.person_id + c.guardian_id);
    const { data, error: e } = await supabase.rpc("open_family_chat", { p_person_id: c.person_id, p_guardian_id: c.guardian_id });
    setBusy("");
    if (e) return setError(chatError(e, "Could not open the conversation."));
    onOpen({
      thread_id: data, kind: "family", title: c.guardian_name,
      subtitle: (c.relation || "Guardian") + " of " + c.student_name + (c.class_label ? " · " + c.class_label : ""), unread: 0, can_post: true,
    });
  }

  return (
    <div className="glass space-y-3 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Message a parent</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full text-slate-500 hover:bg-black/5"><X className="h-4 w-4" /></button>
      </div>
      <label className="relative block">
        <span className="sr-only">Search by student, parent or class</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Student, parent or class" className={fieldClass + " pl-9"} />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {contacts === null ? (
        <ListSkeleton />
      ) : contacts.length === 0 ? (
        <p className="text-sm text-slate-600">No parents are connected yet. The office makes a connection code for each student on the People page.</p>
      ) : (
        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {shown.map((c) => (
            <li key={c.person_id + c.guardian_id}>
              <button type="button" disabled={!!busy} onClick={() => open(c)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/70 disabled:opacity-60">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{c.guardian_name} <span className="font-normal text-slate-500">({c.relation || "Guardian"})</span></span>
                  <span className="block truncate text-xs text-slate-500">{c.student_name}{c.class_label ? " · " + c.class_label : ""}</span>
                </span>
                {c.thread_id && <span className="text-xs text-slate-500">Open</span>}
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Nobody matches.</li>}
        </ul>
      )}
    </div>
  );
}

export default function Messages() {
  const shown = useShown();
  const whileShown = useWhileShown();
  const { business, role, ready } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const [params, setParams] = useSearchParams();
  const openId = params.get("t") || "";
  const [userId, setUserId] = useState(/** @type {string | null} */ (null));
  const [inbox, setInbox] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [canMessageParents, setCanMessageParents] = useState(false);
  const [started, setStarted] = useState(/** @type {any} */ (null)); // a parent conversation opened from the picker, before its first message
  const reloadTimer = useRef(/** @type {any} */ (null));

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const load = useCallback(async () => {
    if (!business) return;
    const { data, error: e } = await supabase.rpc("chat_inbox", { p_business_id: business.id });
    if (e) return setError(chatError(e, "Could not load messages."));
    setError("");
    setInbox(unlessSame(data ?? []));
  }, [business]);

  // New messages anywhere this person can read: count them again (a short pause groups bursts).
  useEffect(() => {
    if (!business) return;
    load();
    return whileShown(load, 60000);
  }, [business, load, whileShown]);
  useEffect(() => {
    if (!business || !shown) return;
    const channel = supabase
      .channel("chat-inbox-" + business.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: "business_id=eq." + business.id }, () => {
        clearTimeout(reloadTimer.current);
        reloadTimer.current = setTimeout(() => {
          load();
          recountBadges();
        }, 800);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
      clearTimeout(reloadTimer.current);
    };
  }, [business, load, shown]);

  // Whether the "Message a parent" button is useful: owner/admins, or a class teacher with connected parents.
  useEffect(() => {
    if (!business) return;
    if (isAdmin) return setCanMessageParents(true);
    supabase.rpc("chat_family_contacts", { p_business_id: business.id }).then(({ data }) => setCanMessageParents((data ?? []).length > 0));
  }, [business, isAdmin]);

  const sections = useMemo(() => inboxSections(inbox ?? []), [inbox]);
  const current = inbox?.find((r) => r.thread_id === openId) ?? (started?.thread_id === openId ? started : null);
  const onRead = useCallback(() => {
    load();
    recountBadges();
  }, [load]);

  if (ready && !business) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <div className="glass space-y-2 rounded-2xl p-8 text-center text-sm text-slate-600">
          <p>Messages are for a school's team. This login is not part of a school team.</p>
          <p>Parents and guardians: <Link to="/family" className="font-semibold underline">open the family page</Link> to write to the class teacher.</p>
        </div>
      </div>
    );
  }
  if (business && !hasModule(business, "school.family")) {
    return <div className="mx-auto max-w-3xl p-6"><div className="glass rounded-2xl p-8 text-center text-sm text-slate-600">Messages are for schools for now.</div></div>;
  }

  const open = (id) => setParams({ t: id });
  const readOnlyNote = current?.kind === "family"
    ? "This parent is no longer connected to the student. The conversation is kept as a record and cannot get new messages."
    : "";

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 pb-28 sm:p-6">
      <PageHeader title="Messages" className={(openId ? "hidden lg:flex" : "")}
          text={<>The staff room, your class chats and private conversations with parents. Parents never see staff or class chats.</>}>
        {canMessageParents && !picking && (
          <button type="button" onClick={() => setPicking(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> Message a parent
          </button>
        )}
      </PageHeader>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={"space-y-4 " + (openId ? "hidden lg:block" : "")} aria-label="Conversations">
          {picking && (
            <ParentPicker business={business} onClose={() => setPicking(false)}
              onOpen={(row) => { setPicking(false); setStarted(row); open(row.thread_id); }} />
          )}
          {inbox === null ? (
            <ListSkeleton />
          ) : (
            <>
              {[["Staff room", sections.staff], ["Class chats", sections.classes], ["Parents", sections.families]].map(([label, rows]) =>
                rows.length || label === "Parents" ? (
                  <nav key={label} aria-label={label} className="glass rounded-2xl p-2">
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">{label}</p>
                    {rows.length ? (
                      <div className="space-y-0.5">
                        {rows.map((r) => <ThreadButton key={r.thread_id} row={r} active={r.thread_id === openId} onOpen={() => open(r.thread_id)} />)}
                      </div>
                    ) : (
                      <p className="px-3 pb-3 pt-1 text-sm text-slate-500">
                        {canMessageParents ? "No conversations with parents yet." : "Parents' messages reach the class teacher and the office."}
                      </p>
                    )}
                  </nav>
                ) : null,
              )}
              {sections.classes.length === 0 && (
                <p className="px-1 text-xs text-slate-500">Class chats appear for the class teacher and the subject teachers of each class (set on Classes, with logins linked on People).</p>
              )}
            </>
          )}
        </aside>

        <section className={"glass h-[calc(100dvh-11rem)] min-h-[420px] flex-col overflow-hidden rounded-2xl lg:h-[calc(100dvh-12rem-var(--shell-bottom))] " + (openId ? "flex" : "hidden lg:flex")}
          aria-label={current ? current.title : "Conversation"}>
          {current && userId ? (
            <>
              <div className="flex items-center gap-2 border-b border-sage-200 px-2 py-2 sm:px-3">
                <button type="button" onClick={() => setParams({})} aria-label="Back to all conversations" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-sage-100 lg:hidden">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0 px-1">
                  <h2 className="truncate font-semibold">{current.title}</h2>
                  <p className="truncate text-xs text-slate-500">{current.subtitle}</p>
                </div>
              </div>
              <ChatThread key={current.thread_id} threadId={current.thread_id} userId={userId} canPost={current.can_post} isAdmin={isAdmin}
                readOnlyNote={readOnlyNote} onRead={onRead} className="min-h-0 flex-1" />
            </>
          ) : (
            <div className="grid h-full place-items-center p-8 text-center text-sm text-slate-500">
              <div className="grid justify-items-center gap-2">
                <MessageCircle className="h-6 w-6 text-slate-400" aria-hidden="true" />
                {openId && inbox !== null ? "This conversation is not available to you." : "Choose a conversation."}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
