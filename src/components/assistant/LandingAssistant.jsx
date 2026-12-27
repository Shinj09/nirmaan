import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Send, X } from "lucide-react";
import AiMonkey from "../ui/AiMonkey.jsx";
import { supabase } from "../../lib/supabase.js";

const GREETING = "Hi! Ask me anything about NIRMAAN: what it does, what it costs, or how to start.";
const SUGGESTIONS = [
  "What can NIRMAAN do today?",
  "What does it cost?",
  "Can customers pay online?",
  "Do I need technical skills?",
];

function Dots() {
  return (
    <span className="inline-flex gap-1" aria-label="Typing">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-2 w-2 rounded-full bg-slate-400"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
    </span>
  );
}

// A live helper for visitors. It only knows facts about NIRMAAN, and the server limits how much it can be used.
export default function LandingAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]); // { role: "user" | "assistant", text, isError? }
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [messages, busy, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(text) {
    const clean = text.trim();
    if (!clean || busy) return;
    const history = [...messages.filter((m) => !m.isError), { role: "user", text: clean }];
    setMessages([...messages, { role: "user", text: clean }]);
    setInput("");
    setBusy(true);

    const { data, error } = await supabase.functions.invoke("ask-nirmaan", {
      body: { messages: history.slice(-8).map(({ role, text: t }) => ({ role, text: t })) },
    });
    setBusy(false);

    if (error) {
      let msg = "Sorry, I could not answer just now. Please try again in a moment.";
      try {
        const j = await error.context.json();
        if (j?.error) msg = j.error;
      } catch {
        /* keep the default message */
      }
      return setMessages((m) => [...m, { role: "assistant", text: msg, isError: true }]);
    }
    setMessages((m) => [...m, { role: "assistant", text: data?.reply || "Sorry, I could not answer just now.", isError: !data?.reply }]);
  }

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            role="dialog"
            aria-label="NIRMAAN assistant"
            className="fixed bottom-24 right-4 z-50 flex max-h-[min(36rem,75vh)] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-2xl sm:right-6"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
          >
            <div className="flex items-center gap-3 bg-forest-900 px-4 py-3 text-white">
              <span className="rounded-full bg-amber-100 p-1.5"><AiMonkey className="block h-12 w-12" mood={busy ? "thinking" : input ? "typing" : "idle"} look={(input.length % 32) / 32} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Ask NIRMAAN</p>
                <p className="text-xs text-sage-200">AI assistant. It can make mistakes.</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-lg p-1.5 hover:bg-forest-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div ref={boxRef} className="flex-1 space-y-3 overflow-y-auto bg-cream px-4 py-4 text-sm" aria-live="polite">
              <p className="max-w-[88%] rounded-2xl border border-sage-200 bg-white px-4 py-2.5">{GREETING}</p>
              {messages.length === 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {SUGGESTIONS.map((s) => (
                    <motion.button
                      key={s}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => send(s)}
                      className="rounded-full border border-forest-700/30 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 hover:bg-sage-100"
                    >
                      {s}
                    </motion.button>
                  ))}
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={"flex " + (m.role === "user" ? "justify-end" : "justify-start")}>
                  <p
                    className={
                      "max-w-[88%] whitespace-pre-line rounded-2xl px-4 py-2.5 " +
                      (m.role === "user"
                        ? "bg-forest-900 text-white"
                        : m.isError
                          ? "border border-red-200 bg-red-50 text-red-800"
                          : "border border-sage-200 bg-white")
                    }
                  >
                    {m.text}
                  </p>
                </div>
              ))}
              {busy && (
                <div className="flex justify-start"><p className="rounded-2xl border border-sage-200 bg-white px-4 py-3"><Dots /></p></div>
              )}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-center gap-2 border-t bg-white p-3">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={500}
                disabled={busy}
                placeholder="Type your question"
                aria-label="Your question"
                className="flex-1 rounded-xl border border-sage-300 bg-cream px-3 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20 disabled:opacity-60"
              />
              <button disabled={busy || !input.trim()} aria-label="Send" className="grid h-10 w-10 place-items-center rounded-xl bg-amber-500 text-forest-950 hover:bg-amber-400 disabled:opacity-40">
                <Send className="h-5 w-5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close assistant" : "Ask NIRMAAN a question"}
        aria-expanded={open}
        className="fixed bottom-5 right-4 z-50 flex items-center gap-2 rounded-full bg-forest-900 px-5 py-3.5 font-semibold text-white shadow-xl hover:bg-forest-800 sm:right-6"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.5, duration: 0.5 }}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
      >
        <AiMonkey className="-my-2 h-10 w-10" />
        <span className="hidden sm:inline">Ask NIRMAAN</span>
      </motion.button>
    </>
  );
}