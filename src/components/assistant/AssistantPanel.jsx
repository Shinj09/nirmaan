import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Check, ImagePlus, Loader2, X } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { callAssistant } from "../../lib/assistantApi.js";
import { cleanAction } from "../../lib/assistantActions.js";
import { navGroupsFor } from "../app/nav.js";
import { itemWords } from "../../templates/industries.js";
import { hasModule } from "../../platform/registry.js";
import { prepareImageForAi, uploadBusinessImage, validateImageFile } from "../../utils/imageUpload.js";
import { handPhotos } from "../../lib/photoHandoff.js";
import { asksForDayBook } from "../../lib/dayBook.js";
import DayBookCard from "./DayBookCard.jsx";
import AiMonkey from "../ui/AiMonkey.jsx";

const rs = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const field = "w-full rounded-lg border border-sage-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-forest-700";

function greeting(role, noun, school) {
  const who = school ? "Who is absent today?" : "Who is in today?";
  return role === "staff"
    ? { text: "Hi! Ask me about today's attendance, orders and enquiries.", chips: [who, "Any new enquiries?"] }
    : {
        text: "Hi! Send me a photo and I will add it as a " + noun + ", or a photo of your whole list and I will read all of it." + (school ? "" : " Or a photo of your day book, and I will fill in your books for you to check.") + " I can also change prices, mark things sold out, and tell you who is in today and about new orders and enquiries.",
        chips: ["Add from a photo", ...(school ? [] : ["Read my day book"]), who, school ? "Any new enquiries?" : "New orders today?"],
      };
}

// A change the assistant suggests. Nothing is saved until the person presses the button.
function ActionCard({ msg, products, onConfirm, onCancel }) {
  const a = msg.action;
  const [draft, setDraft] = useState(a.type === "add_item" ? { name: a.name, price: String(a.price), category: a.category } : null);
  if (a.type === "open") {
    return (
      <button type="button" onClick={() => onConfirm(msg, null)} className="mt-2 rounded-full bg-forest-900 px-4 py-1.5 text-xs font-semibold text-white">
        Open {a.page === "items" ? "your list" : a.page === "ai" ? "the AI builder" : a.page === "sales" ? "Record a sale" : a.page === "analytics" ? "Analytics and books" : a.page}
      </button>
    );
  }
  if (a.type === "read_menu") {
    return (
      <button type="button" onClick={() => onConfirm(msg, null)} className="mt-2 rounded-full bg-forest-900 px-4 py-1.5 text-xs font-semibold text-white">
        Read every item and let me check
      </button>
    );
  }
  const done = msg.status === "done";
  const busy = msg.status === "saving";
  const off = done || msg.status === "cancelled";
  const item = a.type === "edit_item" ? products.find((p) => p.id === a.itemId) : null;
  return (
    <div className="mt-2 rounded-2xl border border-sage-200 bg-white p-3 text-sm shadow-sm">
      {a.type === "add_item" ? (
        <div className="flex gap-3">
          {a.usePhoto && msg.photoPreview && <img src={msg.photoPreview} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1 space-y-1.5">
            <input aria-label="Name" className={field} disabled={off} maxLength={100} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <div className="flex gap-1.5">
              <input aria-label="Price in rupees" className={field} disabled={off} inputMode="decimal" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
              <input aria-label="Category" className={field} disabled={off} maxLength={60} placeholder="Category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
            </div>
          </div>
        </div>
      ) : (
        <div>
          <p className="font-semibold">{item?.name ?? "Item"}</p>
          <ul className="mt-1 space-y-0.5 text-slate-700">
            {"name" in a.changes && <li>Name → {a.changes.name}</li>}
            {"price" in a.changes && <li>Price {item ? rs(item.price) : ""} → {rs(a.changes.price)}</li>}
            {"category" in a.changes && <li>Category → {a.changes.category || "none"}</li>}
            {"description" in a.changes && <li>New description</li>}
            {"in_stock" in a.changes && (
              <li>{a.changes.in_stock ? "Available again" : "Sold out: stays on your website, greyed out, and cannot be ordered"}</li>
            )}
          </ul>
        </div>
      )}
      {msg.error && <p className="mt-2 text-xs text-red-600">{msg.error}</p>}
      <div className="mt-2.5 flex items-center gap-2">
        {done ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700"><Check className="h-3.5 w-3.5" /> Saved</span>
        ) : msg.status === "cancelled" ? (
          <span className="text-xs text-slate-500">Cancelled</span>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => onConfirm(msg, draft)} className="rounded-full bg-forest-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
              {busy ? "Saving..." : a.type === "add_item" ? "Add it" : "Save change"}
            </button>
            <button type="button" disabled={busy} onClick={() => onCancel(msg)} className="rounded-full px-3 py-1.5 text-xs text-slate-600 hover:bg-sage-100">
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// The assistant's own chat, opened by the floating button. It answers from your data and can
// suggest a change; the change is saved with YOUR login only after you confirm it.
export default function AssistantPanel({ business, role, side = "right", onClose }) {
  const navigate = useNavigate();
  const noun = itemWords(business.business_type).noun;
  const hello = greeting(role, noun, hasModule(business, "school.classes"));
  const [messages, setMessages] = useState(/** @type {any[]} */ ([{ id: 0, role: "assistant", text: hello.text, chips: hello.chips }]));
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState([]);
  const fileRef = useRef(null);
  const listRef = useRef(null);
  const nextId = useRef(1);
  const wantsBook = useRef(false); // the photo about to be chosen is a page of the day book
  const canReadBook = role !== "staff" && !hasModule(business, "school.classes");

  async function loadProducts() {
    const { data } = await supabase.from("products").select("id, name, price, category, is_available, in_stock").eq("business_id", business.id);
    setProducts(data ?? []);
    return data ?? [];
  }
  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business.id]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const patch = (id, changes) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...changes } : m)));

  async function attach(file) {
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) return setMessages((l) => [...l, { id: nextId.current++, role: "assistant", text: problem }]);
    const preview = URL.createObjectURL(file);
    setPhoto({ file, preview, ai: null, book: wantsBook.current });
    wantsBook.current = false;
    try {
      const ai = await prepareImageForAi(file, 768);
      setPhoto((p) => (p && p.preview === preview ? { ...p, ai } : p));
    } catch {
      setPhoto(null);
    }
  }

  // Handwriting needs a sharper photo than a product does.
  async function readBook(file) {
    let ai;
    try {
      ai = await prepareImageForAi(file, 1600);
      if (ai.data.length > 900_000) ai = await prepareImageForAi(file, 1100);
    } catch {
      return { text: "I could not open this photo. Please try another one." };
    }
    const res = await callAssistant({ business_id: business.id, mode: "daybook", photo: ai });
    if (res.error) return { text: res.error };
    const page = res.data?.page;
    if (!page?.isDayBook) return { text: "I could not find money in and out in this photo. Lay the page flat, in good light, and take the photo from straight above." };
    return { text: `I read ${page.lines.length} ${page.lines.length === 1 ? "line" : "lines"}. Please check them: I can misread handwriting.`, page };
  }

  async function send(raw) {
    const typed = raw.trim();
    if (busy || (photo && !photo.ai)) return;
    if (!typed && !photo) return;
    const book = Boolean(photo && canReadBook && (photo.book || asksForDayBook(typed)));
    const text = typed || (book ? "Read my day book." : "Add this as a " + noun + ".");
    const sentPhoto = photo;
    const mine = { id: nextId.current++, role: "user", text, photoPreview: sentPhoto?.preview };
    const history = [...messages, mine];
    setMessages(history);
    setInput("");
    setPhoto(null);
    setBusy(true);
    if (book) {
      const answer = await readBook(sentPhoto.file);
      setBusy(false);
      return setMessages((l) => [...l, { id: nextId.current++, role: "assistant", ...answer }]);
    }
    const res = await callAssistant({
      business_id: business.id,
      messages: history.filter((m) => m.text).map((m) => ({ role: m.role, text: m.text })),
      photo: sentPhoto ? sentPhoto.ai : undefined,
    });
    if (!res.error && res.data.action?.type === "read_daybook" && sentPhoto && canReadBook) {
      const answer = await readBook(sentPhoto.file);
      setBusy(false);
      return setMessages((l) => [...l, { id: nextId.current++, role: "assistant", ...answer }]);
    }
    setBusy(false);
    if (res.error) return setMessages((l) => [...l, { id: nextId.current++, role: "assistant", text: res.error }]);
    const list = res.data.action?.type === "edit_item" ? await loadProducts() : products;
    // The pages in this person's own menu, so "open" never leads to a page they don't have.
    const pages = new Set(navGroupsFor(business, role).flatMap((g) => g.items.map((i) => i.to)));
    const action = cleanAction(res.data.action, { role, products: list, hasPhoto: !!sentPhoto, pages });
    setMessages((l) => [
      ...l,
      {
        id: nextId.current++,
        role: "assistant",
        text: res.data.reply,
        chips: res.data.quickReplies,
        action,
        photoFile: (action?.type === "add_item" && action.usePhoto) || action?.type === "read_menu" ? sentPhoto.file : null,
        photoPreview: sentPhoto?.preview,
      },
    ]);
  }

  async function confirm(msg, draft) {
    const a = msg.action;
    if (a.type === "open") {
      navigate(a.path);
      return onClose();
    }
    if (a.type === "read_menu") {
      handPhotos(msg.photoFile ? [msg.photoFile] : []);
      navigate("/menu?add=photo");
      return onClose();
    }
    patch(msg.id, { status: "saving", error: "" });
    let error = null;
    if (a.type === "add_item") {
      // Check the person's edits again: the same rules as the AI's suggestion.
      const checked = /** @type {any} */ (cleanAction({ ...a, ...draft, usePhoto: a.usePhoto }, { role, products, hasPhoto: !!msg.photoFile }));
      if (!checked) return patch(msg.id, { status: "", error: "Please give a name and a price in rupees." });
      let image_url = null;
      if (checked.usePhoto && msg.photoFile) {
        try {
          image_url = (await uploadBusinessImage(business.id, msg.photoFile, 1200)).url;
        } catch (e) {
          return patch(msg.id, { status: "", error: "Could not upload the photo: " + (e?.message || "try again.") });
        }
      }
      ({ error } = await supabase.from("products").insert({
        business_id: business.id,
        name: checked.name,
        price: checked.price,
        category: checked.category,
        description: checked.description,
        image_url,
      }));
    } else if (a.type === "edit_item") {
      ({ error } = await supabase
        .from("products")
        .update({ ...a.changes, updated_at: new Date().toISOString() })
        .eq("id", a.itemId)
        .eq("business_id", business.id));
    }
    if (error) return patch(msg.id, { status: "", error: "Not saved: " + error.message });
    patch(msg.id, { status: "done" });
    loadProducts();
    window.dispatchEvent(new Event("nirmaan:items-changed"));
  }

  function chip(c) {
    wantsBook.current = c === "Read my day book";
    if (c === "Add from a photo" || wantsBook.current) fileRef.current?.click();
    else send(c);
  }

  return (
    <motion.section
      role="dialog"
      aria-label="NIRMAAN assistant"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className={
        "glass fixed bottom-24 z-40 flex h-[min(36rem,calc(100dvh-8rem))] w-[min(25rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl shadow-2xl shadow-forest-900/20 " +
        (side === "left" ? "left-3" : "right-3")
      }
    >
      <header className="flex items-center gap-2.5 border-b border-black/5 px-4 py-3">
        <AiMonkey className="h-14 w-14" mood={busy ? "thinking" : input ? "typing" : "idle"} look={(input.length % 40) / 40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">NIRMAAN Assistant</p>
          <p className="truncate text-xs text-slate-500">{business.name} · asks before changing anything</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close assistant" className="rounded-full p-1.5 text-slate-500 hover:bg-black/5 hover:text-slate-900">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex flex-col items-end" : ""}>
            {m.role === "user" && m.photoPreview && <img src={m.photoPreview} alt="" className="mb-1 h-24 w-24 rounded-xl object-cover" />}
            <p className={"inline-block max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-sm " + (m.role === "user" ? "bg-forest-900 text-white" : "bg-white text-slate-800 shadow-sm")}>
              {m.text}
            </p>
            {m.page && <DayBookCard business={business} page={m.page} onOpenBooks={() => { navigate("/analytics?tab=journal"); onClose(); }} />}
            {m.action && m.action.type !== "read_daybook" && <ActionCard msg={m} products={products} onConfirm={confirm} onCancel={(x) => patch(x.id, { status: "cancelled" })} />}
            {m.chips?.length > 0 && m.id === messages[messages.length - 1].id && !busy && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.chips.map((c) => (
                  <button key={c} type="button" onClick={() => chip(c)} className="rounded-full border border-sage-300 bg-white/80 px-3 py-1 text-xs hover:bg-white">
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <p className="inline-flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2 text-sm text-slate-500 shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking...
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        data-busy={busy}
        style={/** @type {any} */ ({ "--edge-r": "1.25rem" })}
        className="ai-edge m-3 mt-0 rounded-[1.25rem] bg-white p-2 shadow-sm"
      >
        <AnimatePresence>
          {photo && (
            <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="relative mb-2 ml-1 inline-block h-14 w-14 overflow-hidden rounded-xl">
              <img src={photo.preview} alt="Photo to send" className="h-full w-full object-cover" />
              <button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/55 text-white">
                <X className="h-3 w-3" />
              </button>
            </motion.span>
          )}
        </AnimatePresence>
        {photo && <p className="mb-1 px-1 text-xs text-slate-600">Google&apos;s AI reads this photo. Cover names or numbers it should not see.</p>}
        <div className="flex items-end gap-1.5">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Choose a photo for the assistant"
            onChange={(e) => {
              attach(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => { wantsBook.current = false; fileRef.current?.click(); }} disabled={busy || role === "staff"} aria-label="Attach a photo"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-sage-100 hover:text-slate-900 disabled:opacity-30">
            <ImagePlus className="h-5 w-5" />
          </button>
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            maxLength={600}
            placeholder={photo ? "Say what it is, or just send" : "Ask or tell me what to do"}
            aria-label="Message to the assistant"
            className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none placeholder:text-slate-400"
          />
          <button type="submit" disabled={busy || (photo && !photo.ai) || (!input.trim() && !photo)} aria-label="Send"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest-900 text-white disabled:opacity-30">
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
      </form>
    </motion.section>
  );
}
