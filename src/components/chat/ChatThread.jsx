import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ImagePlus, Loader2, MoreHorizontal, Send, X } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { formatBoth } from "../../lib/bsDate.js";
import { CHAT_BUCKET, uploadChatPhoto, validateImageFile } from "../../utils/imageUpload.js";
import {
  CHAT_PHOTO_SIZE, MAX_MESSAGE, MESSAGE_COLUMNS, canDeleteMessage, chatError, cleanMessage, groupByDay, mergeMessage,
  minutesLeftToDelete, senderLabel, timeLabel,
} from "../../lib/chat.js";

// One conversation: its messages with live updates, photos, and the box to write in.
// Used by the school's Messages page and by parents on /family. The database decides who may read,
// write, delete and hide (migration 0018); this screen only offers what it allows.
// Give it key={threadId} so a different conversation starts fresh.

const PAGE = 60;
const LINK_SECONDS = 3600;

/** @param {{ m: import("../../lib/chat.js").ChatMessage, mine: boolean, url: string | undefined, now: number, userId: string, isAdmin: boolean,
 *   onDelete: () => void, onHide: (hide: boolean) => void, onPhotoError: () => void }} props */
function Bubble({ m, mine, url, now, userId, isAdmin, onDelete, onHide, onPhotoError }) {
  const [options, setOptions] = useState(false);
  const deletable = canDeleteMessage(m, userId, now);
  return (
    <li className={"flex " + (mine ? "justify-end" : "justify-start")}>
      <div className={"flex max-w-[88%] flex-col sm:max-w-[75%] " + (mine ? "items-end" : "items-start")}>
        {!mine && <p className="mb-0.5 px-1 text-xs font-semibold text-slate-600">{senderLabel(m)}</p>}
        <div className="flex items-start gap-1">
          {isAdmin && !m.deleted_at && mine && (
            <button type="button" onClick={() => setOptions((o) => !o)} aria-expanded={options} aria-label="Message options"
              className="grid h-11 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-sage-100 hover:text-slate-700">
              <MoreHorizontal className="h-4 w-4" />
            </button>
          )}
          <div className={"rounded-2xl px-3.5 py-2 text-sm shadow-sm " + (m.hidden_at ? "ring-2 ring-amber-400 " : "") +
            (mine ? "rounded-br-md bg-forest-900 text-white" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-sage-200")}>
            {m.deleted_at ? (
              <p className="italic opacity-75">Message deleted</p>
            ) : (
              <>
                {m.photo_path && (url ? (
                  <a href={url} target="_blank" rel="noreferrer" className="mb-1 block">
                    <img src={url} alt={"Photo from " + (m.sender_name || "a member")} loading="lazy" onError={onPhotoError}
                      className="max-h-72 w-auto max-w-full rounded-xl object-contain" />
                  </a>
                ) : (
                  <p className="mb-1 grid h-28 w-44 max-w-full place-items-center rounded-xl bg-black/5 text-xs">{url === "" ? "Photo not available" : "Loading photo..."}</p>
                ))}
                {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
              </>
            )}
            <p className={"mt-1 text-right text-[11px] " + (mine ? "text-white/75" : "text-slate-500")}>{timeLabel(m.created_at)}</p>
          </div>
          {isAdmin && !m.deleted_at && !mine && (
            <button type="button" onClick={() => setOptions((o) => !o)} aria-expanded={options} aria-label="Message options"
              className="grid h-11 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-sage-100 hover:text-slate-700">
              <MoreHorizontal className="h-4 w-4" />
            </button>
          )}
        </div>
        {(m.hidden_at || deletable || (isAdmin && options && !m.deleted_at)) && (
          <div className="flex flex-wrap items-center gap-1 px-1 text-xs">
            {m.hidden_at && <span className="font-semibold text-amber-700">Hidden from others</span>}
            {deletable && (
              <button type="button" onClick={onDelete} className="min-h-11 rounded-full px-3 text-red-600 hover:bg-red-50">
                Delete ({minutesLeftToDelete(m, now)} min left)
              </button>
            )}
            {isAdmin && (options || m.hidden_at) && !m.deleted_at && (
              <button type="button" onClick={() => { setOptions(false); onHide(!m.hidden_at); }} className="min-h-11 rounded-full px-3 font-semibold text-forest-800 hover:bg-sage-100">
                {m.hidden_at ? "Show again" : "Hide from others"}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * @param {{ threadId: string, userId: string, canPost: boolean, isAdmin?: boolean, readOnlyNote?: string,
 *   onRead?: () => void, className?: string }} props
 */
export default function ChatThread({ threadId, userId, canPost, isAdmin = false, readOnlyNote = "", onRead, className = "" }) {
  const [messages, setMessages] = useState(/** @type {import("../../lib/chat.js").ChatMessage[]} */ ([]));
  const [loading, setLoading] = useState(true);
  const [hasOlder, setHasOlder] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState(/** @type {null | { file: File, preview: string }} */ (null));
  const [sending, setSending] = useState(false);
  const [urls, setUrls] = useState(/** @type {Record<string, string>} */ ({}));
  const [now, setNow] = useState(() => Date.now());
  const listRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const atBottom = useRef(true);
  const fileRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const textRef = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  const retried = useRef(new Set());
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const inputId = useId();

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from("chat_messages").select(MESSAGE_COLUMNS)
      .eq("thread_id", threadId).order("created_at", { ascending: false }).limit(PAGE);
    setLoading(false);
    if (e) return setError(chatError(e, "Could not load messages."));
    // Keep older pages that were already opened; replace what this page covers.
    setMessages((list) => {
      const oldest = data.length ? data[data.length - 1].created_at : null;
      const kept = oldest && data.length === PAGE ? list.filter((m) => Date.parse(m.created_at) < Date.parse(oldest)) : [];
      return data.reduce((acc, m) => mergeMessage(acc, m), kept);
    });
    setHasOlder((had) => had || data.length === PAGE);
  }, [threadId]);

  const markRead = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    const { error: e } = await supabase.rpc("mark_chat_read", { p_thread_id: threadId });
    if (!e) onReadRef.current?.();
  }, [threadId]);

  // First load, then live updates. Hidden messages are not sent live to people who can no longer see
  // them, so the list is loaded again whenever the page comes back into view.
  useEffect(() => {
    load();
    const filter = "thread_id=eq." + threadId;
    const merge = (payload) => setMessages((list) => mergeMessage(list, /** @type {any} */ (payload.new)));
    const channel = supabase
      .channel("chat-" + threadId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter }, merge)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages", filter }, merge)
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        load();
        markRead();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [threadId, load, markRead]);

  const lastId = messages.length ? messages[messages.length - 1].id : "";
  useEffect(() => {
    if (lastId) markRead();
  }, [lastId, markRead]);
  // The delete buttons count down from the newest time, not from when the page opened.
  useEffect(() => {
    setNow(Date.now());
  }, [messages]);

  // Short-lived links for the photos this person may see.
  const paths = useMemo(() => messages.filter((m) => m.photo_path && !m.deleted_at).map((m) => /** @type {string} */ (m.photo_path)), [messages]);
  useEffect(() => {
    const missing = paths.filter((p) => !(p in urls));
    if (!missing.length) return;
    let cancelled = false;
    supabase.storage.from(CHAT_BUCKET).createSignedUrls(missing, LINK_SECONDS).then(({ data }) => {
      if (cancelled) return;
      setUrls((u) => {
        const next = { ...u };
        for (const p of missing) next[p] = data?.find((d) => d.path === p)?.signedUrl || "";
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [paths, urls]);

  function photoFailed(path) {
    // The link may have run out: ask for a new one once.
    if (retried.current.has(path)) return setUrls((u) => ({ ...u, [path]: "" }));
    retried.current.add(path);
    setUrls((u) => {
      const next = { ...u };
      delete next[path];
      return next;
    });
  }

  // Stay at the newest message unless the person has scrolled up to read older ones.
  useEffect(() => {
    const el = listRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, urls]);
  function onScroll() {
    const el = listRef.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest) return;
    const { data, error: e } = await supabase.from("chat_messages").select(MESSAGE_COLUMNS)
      .eq("thread_id", threadId).lt("created_at", oldest.created_at).order("created_at", { ascending: false }).limit(PAGE);
    if (e) return setError(chatError(e, "Could not load older messages."));
    const el = listRef.current;
    const fromBottom = el ? el.scrollHeight - el.scrollTop : 0;
    atBottom.current = false;
    setMessages((list) => data.reduce((acc, m) => mergeMessage(acc, m), list));
    setHasOlder(data.length === PAGE);
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - fromBottom;
    });
  }

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.preview);
  }, [photo]);

  function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) return setError(problem);
    setError("");
    setPhoto({ file, preview: URL.createObjectURL(file) });
  }

  function grow(el) {
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }

  async function send(e) {
    e?.preventDefault();
    if (sending) return;
    const checked = cleanMessage(text, !!photo);
    if ("error" in checked) return setError(checked.error);
    setSending(true);
    setError("");
    let path = null;
    if (photo) {
      try {
        path = await uploadChatPhoto(threadId, photo.file, CHAT_PHOTO_SIZE);
      } catch (err) {
        setSending(false);
        return setError(err instanceof Error ? err.message : "Could not send the photo.");
      }
    }
    const { data, error: e2 } = await supabase.from("chat_messages")
      .insert({ thread_id: threadId, body: checked.value, photo_path: path }).select(MESSAGE_COLUMNS).single();
    setSending(false);
    if (e2) {
      if (path) supabase.storage.from(CHAT_BUCKET).remove([path]);
      return setError(chatError(e2, "Not sent."));
    }
    atBottom.current = true;
    setMessages((list) => mergeMessage(list, data));
    setText("");
    setPhoto(null);
    if (textRef.current) {
      textRef.current.style.height = "";
      textRef.current.focus();
    }
  }

  async function remove(m) {
    if (!window.confirm("Delete this message for everyone? This cannot be undone.")) return;
    const { data: path, error: e } = await supabase.rpc("delete_chat_message", { p_id: m.id });
    if (e) return setError(chatError(e, "Not deleted."));
    if (path) await supabase.storage.from(CHAT_BUCKET).remove([path]);
    setMessages((list) => mergeMessage(list, { ...m, body: "", photo_path: null, deleted_at: new Date().toISOString() }));
  }

  async function setHidden(m, hide) {
    if (hide && !window.confirm("Hide this message? Only the owner and admins will still see it. It stays in the school's records.")) return;
    const { error: e } = await supabase.rpc("hide_chat_message", { p_id: m.id, p_hide: hide });
    if (e) return setError(chatError(e, hide ? "Not hidden." : "Not shown again."));
    setMessages((list) => mergeMessage(list, { ...m, hidden_at: hide ? new Date().toISOString() : null }));
  }

  const groups = groupByDay(messages);
  return (
    <div className={"flex min-h-0 flex-col " + className}>
      <div ref={listRef} onScroll={onScroll} role="log" aria-label="Messages" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4">
        {hasOlder && (
          <button type="button" onClick={loadOlder} className="mx-auto block min-h-11 rounded-full px-4 text-sm font-semibold text-forest-800 hover:bg-sage-100">
            Show older messages
          </button>
        )}
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading...</p>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No messages yet.{canPost ? " Write the first one below." : ""}</p>
        ) : (
          groups.map((g) => (
            <section key={g.day} aria-label={formatBoth(g.day)}>
              <p className="sticky top-0 z-10 mx-auto mb-2 w-fit rounded-full bg-sage-100 px-3 py-1 text-xs text-slate-600 shadow-sm">{formatBoth(g.day)}</p>
              <ul className="space-y-2">
                {g.items.map((m) => (
                  <Bubble key={m.id} m={m} mine={m.sender_id === userId} url={m.photo_path ? urls[m.photo_path] : undefined} now={now} userId={userId}
                    isAdmin={isAdmin} onDelete={() => remove(m)} onHide={(hide) => setHidden(m, hide)} onPhotoError={() => m.photo_path && photoFailed(m.photo_path)} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {error && <p role="alert" className="px-4 pb-1 text-sm text-red-600">{error}</p>}
      {canPost ? (
        <form onSubmit={send} className="border-t border-sage-200 p-2 sm:p-3">
          {photo && (
            <div className="mb-2 flex items-center gap-2">
              <img src={photo.preview} alt="The photo you are about to send" className="h-16 w-16 rounded-lg object-cover" />
              <button type="button" onClick={() => setPhoto(null)} className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm text-slate-600 hover:bg-sage-100">
                <X className="h-4 w-4" /> Remove photo
              </button>
            </div>
          )}
          <div className="flex items-end gap-1.5">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pickPhoto} data-testid="chat-photo-input" />
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Add a photo" title="Add a photo"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-forest-800 hover:bg-sage-100">
              <ImagePlus className="h-5 w-5" />
            </button>
            <label htmlFor={inputId} className="sr-only">Message</label>
            <textarea ref={textRef} id={inputId} rows={1} value={text} maxLength={MAX_MESSAGE} placeholder="Write a message"
              onChange={(e) => { setText(e.target.value); grow(e.target); }}
              onKeyDown={(e) => {
                // Enter sends; Shift+Enter starts a new line. Not while a Nepali or other keyboard is still composing a letter.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border border-sage-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20" />
            <button disabled={sending} aria-label="Send" title="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-forest-900 text-white disabled:opacity-50">
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
          {text.length > MAX_MESSAGE - 200 && <p className="mt-1 text-right text-xs text-slate-500">{text.length} / {MAX_MESSAGE}</p>}
        </form>
      ) : (
        <p className="border-t border-sage-200 p-3 text-center text-sm text-slate-600">{readOnlyNote || "You can read this conversation but not write in it."}</p>
      )}
    </div>
  );
}
