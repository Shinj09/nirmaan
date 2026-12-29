import { useEffect, useRef, useState } from "react";
import { CalendarDays, MessageCircle, Send, X } from "lucide-react";

// The chat bot on a business's website. It only fills the cart and shows the way to the booking page: the visitor
// still checks the order or picks the time, and the shop confirms it. The words stay in this browser tab and are gone after a reload.

const money = (/** @type {number} */ n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const ITEM_STARTERS = ["What do you have?", "के के पाइन्छ?"];
const SERVICE_STARTERS = ["Which services do you have?", "When are you open?", "सेवाको मूल्य कति हो?"];

/**
 * @param {{
 *   name: string, theme: any, lines: { id: string, productId: string, optionId?: string, name: string, price: number, qty: number }[], total: number,
 *   whatsapp: string, canOrder: boolean, bookHref: string, onAsk: (messages: any[], cart: any[]) => Promise<{ reply?: string, items?: any[], error?: string }>,
 *   onItems: (items: any[]) => void, onClose: () => void, onCheckout: () => void,
 *   messages: { role: string, text: string }[], setMessages: (next: any) => void,
 * }} props
 */
export default function OrderBot({ name, theme, lines, total, whatsapp, canOrder, bookHref, onAsk, onItems, onClose, onCheckout, messages, setMessages }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const field = useRef(/** @type {HTMLInputElement | null} */ (null));
  const primary = { backgroundColor: theme.primaryColor, color: theme.onPrimary || "#ffffff" };

  useEffect(() => field.current?.focus(), []);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages, busy, error]);

  async function send(/** @type {string} */ words) {
    const said = words.trim();
    if (!said || busy) return;
    const next = [...messages, { role: "user", text: said }];
    setMessages(next);
    setText("");
    setError("");
    setBusy(true);
    const res = await onAsk(next.slice(-9), lines.map((l) => ({ product_id: l.productId, variant_id: l.optionId, quantity: l.qty })));
    setBusy(false);
    if (res.error || !res.reply) {
      // The question goes back into the field, so nobody types it twice.
      setMessages(messages);
      setText(said);
      return setError(res.error || "Something went wrong. Please try again.");
    }
    onItems(res.items ?? []);
    setMessages([...next, { role: "assistant", text: res.reply }]);
  }

  return (
    <div role="dialog" aria-label={"Chat with " + name} onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="site-rise fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] flex-col rounded-t-2xl bg-white text-slate-900 shadow-2xl sm:inset-x-auto sm:bottom-5 sm:left-5 sm:h-[34rem] sm:max-h-[85dvh] sm:w-96 sm:rounded-2xl">
      <div style={primary} className="flex items-center justify-between gap-2 rounded-t-2xl py-2 pl-4 pr-1">
        <div className="min-w-0">
          <p className="truncate font-semibold">{name}</p>
          <p className="text-xs">AI chat bot. It can make mistakes.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close the chat" className="flex h-11 w-11 shrink-0 items-center justify-center"><X className="h-5 w-5" /></button>
      </div>

      <div ref={box} role="log" aria-live="polite" className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
        <p className="w-fit max-w-[85%] rounded-2xl bg-slate-100 px-3 py-2">{"Namaste! " + (canOrder ? `Ask me about our items${bookHref ? " and services" : ""}, or tell me what you would like and I will put it in your cart.` : "Ask me about our services and prices. You choose the time yourself with the button below.")}</p>
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {(bookHref ? SERVICE_STARTERS : ITEM_STARTERS).map((s) => <button key={s} type="button" onClick={() => send(s)} className="min-h-11 rounded-full border px-3">{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <p key={i} style={m.role === "user" ? primary : undefined}
            className={"w-fit max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3 py-2 " + (m.role === "user" ? "ml-auto" : "bg-slate-100")}>{m.text}</p>
        ))}
        {busy && <p role="status" className="w-fit rounded-2xl bg-slate-100 px-3 py-2 text-slate-600">Writing...</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </div>

      {lines.length > 0 && (
        <div className="border-t px-3 py-2 text-sm">
          <ul className="max-h-24 space-y-0.5 overflow-y-auto">
            {lines.map((l) => <li key={l.id} className="flex justify-between gap-3"><span className="min-w-0 truncate">{l.qty} x {l.name}</span><span className="shrink-0">{money(l.price * l.qty)}</span></li>)}
          </ul>
          <button type="button" onClick={onCheckout} style={primary} className="mt-2 min-h-11 w-full rounded-full font-semibold">Check my order &middot; {money(total)}</button>
          <p className="mt-1 text-center text-xs text-slate-600">Nothing is ordered yet.</p>
        </div>
      )}

      {bookHref && (
        <div className="border-t px-3 py-2">
          <a href={bookHref} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border text-sm font-semibold"><CalendarDays className="h-4 w-4" aria-hidden="true" /> Book a time</a>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="border-t p-3">
        <div className="flex gap-2">
          <input ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} aria-label="Your message" placeholder="Type in English or Nepali" className="min-h-11 min-w-0 flex-1 rounded-full border px-4 text-base" />
          <button disabled={busy || !text.trim()} aria-label="Send" style={primary} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50"><Send className="h-4 w-4" /></button>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          Google&apos;s AI answers, so please keep your phone number and address for the order form. <a href="/privacy" target="_blank" rel="noreferrer" className="underline">Privacy</a>
          {whatsapp && <> &middot; <a href={"https://wa.me/" + whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline"><MessageCircle className="h-3 w-3" aria-hidden="true" />Talk to a person</a></>}
        </p>
      </form>
    </div>
  );
}
