import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

// A scripted sample conversation. It is NOT a live AI. It shows how a customer assistant could work.
const SCRIPTS = {
  en: {
    messages: [
      { role: "customer", text: "Do you have chicken momo?" },
      { role: "ai", text: "Yes! Chicken momo is Rs. 180 for a plate. Would you like to order?" },
      { role: "customer", text: "Yes, 2 plates please. Deliver to Ratnanagar." },
      { role: "ai", text: "Done! 2 plates of chicken momo, Rs. 360, cash on delivery. I have sent your order to the cafe." },
      { role: "order", title: "Order #1042", detail: "2 x Chicken momo · Rs. 360 · Cash on delivery" },
    ],
  },
  ne: {
    messages: [
      { role: "customer", text: "तपाईंसँग चिकन मोमो छ?" },
      { role: "ai", text: "छ! चिकन मोमो एक प्लेट रु. १८० पर्छ। अर्डर गर्न चाहनुहुन्छ?" },
      { role: "customer", text: "हजुर, २ प्लेट दिनुहोस्। रत्ननगरमा पठाइदिनुहोला।" },
      { role: "ai", text: "हुन्छ! २ प्लेट चिकन मोमो, जम्मा रु. ३६०, डेलिभरीमा नगद भुक्तानी। तपाईंको अर्डर क्याफेमा पठाइसकेको छु।" },
      { role: "order", title: "अर्डर #१०४२", detail: "२ × चिकन मोमो · रु. ३६० · डेलिभरीमा नगद" },
    ],
  },
};

export default function ChatDemo() {
  const [lang, setLang] = useState("en");
  const [shown, setShown] = useState(0);
  const [run, setRun] = useState(0);
  const boxRef = useRef(null);
  const messages = SCRIPTS[lang].messages;

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(messages.length);
      return;
    }
    setShown(0);
    const timers = messages.map((_, i) => setTimeout(() => setShown(i + 1), 900 + i * 1500));
    return () => timers.forEach(clearTimeout);
  }, [lang, run]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [shown]);

  const next = messages[shown];
  const typingSide = next && next.role !== "order" ? next.role : null;

  return (
    <div className="space-y-4">
      <div className="mx-auto w-full max-w-xs rounded-[2rem] border-8 border-slate-700 bg-slate-50 shadow-2xl overflow-hidden">
        <div className="bg-amber-600 text-white px-4 py-3">
          <p className="font-semibold text-sm">Sample Cafe</p>
          <p className="text-[11px] opacity-90">Sample conversation (not a live chat)</p>
        </div>
        <div ref={boxRef} className="h-80 overflow-y-auto p-3 space-y-2 text-sm" aria-live="polite">
          {messages.slice(0, shown).map((m, i) =>
            m.role === "order" ? (
              <div key={i} className="rounded-xl border border-green-300 bg-green-50 p-3 text-green-900">
                <p className="font-semibold">{m.title}</p>
                <p className="text-xs">{m.detail}</p>
              </div>
            ) : (
              <div key={i} className={"flex " + (m.role === "customer" ? "justify-end" : "justify-start")}>
                <p
                  className={
                    "max-w-[80%] rounded-2xl px-3 py-2 " +
                    (m.role === "customer" ? "bg-amber-500 text-white" : "bg-white border text-slate-800")
                  }
                >
                  {m.text}
                </p>
              </div>
            )
          )}
          {typingSide && (
            <div className={"flex " + (typingSide === "customer" ? "justify-end" : "justify-start")}>
              <p className="rounded-2xl px-3 py-2 bg-slate-200 text-slate-500 tracking-widest">...</p>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 text-sm">
        {[["en", "English"], ["ne", "नेपाली"]].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setLang(key)}
            className={
              "rounded-full px-3 py-1 border " +
              (lang === key ? "bg-white text-slate-900" : "border-slate-500 text-slate-200")
            }
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setRun((r) => r + 1)}
          className="inline-flex items-center gap-1 text-slate-200 underline"
        >
          <RotateCcw className="w-4 h-4" /> Replay
        </button>
      </div>
    </div>
  );
}