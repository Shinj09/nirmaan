import { useEffect, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Send, RotateCcw, Sparkles, UtensilsCrossed, Check, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { validateSite } from "../templates/schema.js";
import { polishSite } from "../templates/designPolish.js";
import { callBuilder } from "../lib/aiBuilderApi.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";
import InspirationPanel from "../components/ai/InspirationPanel.jsx";
import DesignChecks from "../components/ai/DesignChecks.jsx";
import PhotoImportTab from "../components/ai/PhotoImportTab.jsx";

const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const hex = (v, d) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);

function whatsappNumber(phone) {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("9")) return "977" + d;
  if (d.startsWith("977") && d.length === 13) return d;
  return "";
}

function cleanHighlights(h) {
  const items = (Array.isArray(h?.items) ? h.items : [])
    .map((i) => ({ title: clip(i?.title, 60), text: clip(i?.text, 200) }))
    .filter((i) => i.title)
    .slice(0, 6);
  if (items.length === 0) return null;
  return { type: "highlights", heading: clip(h.heading, 120) || "Why choose us", items };
}

function cleanHours(h) {
  const rows = (Array.isArray(h?.rows) ? h.rows : [])
    .map((r) => ({ day: clip(r?.day, 30), time: clip(r?.time, 40) }))
    .filter((r) => r.day)
    .slice(0, 7);
  if (rows.length === 0) return null;
  return { type: "hours", heading: clip(h.heading, 120) || "Opening hours", rows };
}

// The AI only supplies text, colours and which sections to show. Contact details and links come from the profile.
// Photos, gallery, menu list and email are carried over from the current website.
export function assemble(site, business, existing) {
  const s = site && typeof site === "object" ? site : {};
  const wa = whatsappNumber(business.phone);
  const name = clip(business.name, 80) || "My Business";
  const old = Array.isArray(existing?.sections) ? existing.sections : [];
  const oldHero = old.find((x) => x.type === "hero");
  const keep = (type) => old.filter((x) => x.type === type).slice(0, 5);

  const sections = [
    {
      type: "hero",
      heading: clip(s.hero?.heading, 120) || "Welcome to " + name,
      subheading: clip(s.hero?.subheading, 300),
      buttonText: clip(s.hero?.buttonText, 40) || (wa ? "Order on WhatsApp" : "Contact us"),
      buttonLink: wa ? "https://wa.me/" + wa : "#contact",
      imageUrl: oldHero?.imageUrl || "",
    },
    {
      type: "about",
      heading: clip(s.about?.heading, 120) || "About Us",
      body: clip(s.about?.body, 2000) || clip(business.description, 2000) || "Welcome to " + name + ".",
    },
  ];
  const highlights = cleanHighlights(s.highlights);
  if (highlights) sections.push(highlights);
  else sections.push(...keep("highlights"));

  if (Array.isArray(s.extraSections)) {
    for (const e of s.extraSections.slice(0, 2)) {
      const heading = clip(e?.heading, 120);
      const body = clip(e?.body, 2000);
      if (heading && body) sections.push({ type: "about", heading, body });
    }
  }
  sections.push(...keep("gallery"), ...keep("itemList"));
  const hours = cleanHours(s.hours);
  if (hours) sections.push(hours);
  else sections.push(...keep("hours"));

  const body = sections.slice(0, 19);
  body.push({ type: "contact", heading: "Visit Us", note: clip(s.contactNote, 300) });

  const fontOk = ["modern", "classic", "friendly"].includes(s.theme?.fontStyle);
  return {
    brand: { name, logoUrl: existing?.brand?.logoUrl || "", tagline: clip(s.tagline, 160) },
    theme: {
      primaryColor: hex(s.theme?.primaryColor, "#0f3b37"),
      accentColor: hex(s.theme?.accentColor, "#dcae4a"),
      fontStyle: fontOk ? s.theme.fontStyle : "friendly",
    },
    seo: { title: clip(s.seo?.title, 70) || name, description: clip(s.seo?.description, 160) },
    contact: {
      phone: clip(business.phone, 30),
      whatsapp: wa,
      email: existing?.contact?.email || "",
      address: clip(business.location, 200),
    },
    sections: body,
  };
}

const GREETING = {
  en: {
    role: "assistant",
    text: "Hi! I will ask you a few quick questions, then build your website for you. First: what should your website help customers do most?",
    quickReplies: ["Take orders", "Show my menu", "Get calls and visits", "Look professional"],
  },
  ne: {
    role: "assistant",
    text: "नमस्ते! म केही छोटा प्रश्न सोध्छु, अनि तपाईंको वेबसाइट बनाइदिन्छु। पहिलो प्रश्न: तपाईंको वेबसाइटले ग्राहकलाई मुख्य रूपमा के गर्न मद्दत गरोस्?",
    quickReplies: ["अर्डर लिने", "मेनु देखाउने", "फोन र भ्रमण बढाउने", "व्यावसायिक देखिने"],
  },
};

function Dots() {
  return (
    <span className="inline-flex gap-1" aria-label="The AI is thinking">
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

function BuildTab({ business, existing, setExisting, products, language, inspiration, setInspiration }) {
  const [messages, setMessages] = useState([GREETING[language]]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [polishNotes, setPolishNotes] = useState([]);
  const boxRef = useRef(null);

  // Before the owner has answered anything, the greeting follows the language choice.
  useEffect(() => {
    setMessages((m) => (m.length === 1 ? [GREETING[language]] : m));
  }, [language]);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [messages, busy]);

  async function send(text) {
    const clean = text.trim();
    if (!clean || busy) return;
    const next = [...messages, { role: "user", text: clean }];
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    const res = await callBuilder({
      business_id: business.id,
      mode: "chat",
      language,
      messages: next.map(({ role, text: t }) => ({ role, text: t })),
      inspiration: inspiration || undefined,
      products: products.slice(0, 20).map((p) => ({ name: p.name, category: p.category })),
    });
    setBusy(false);
    if (res.error) return setError(res.error);

    const { action, message, quickReplies, site } = res.data;
    let reply = { role: "assistant", text: message, quickReplies: quickReplies || [] };
    if (action === "build") {
      // The AI proposes; plain code then fixes unreadable colours and applies the inspiration's section order.
      const { site: polished, notes } = polishSite(assemble(site, business, existing), inspiration);
      const result = validateSite(polished);
      if (result.ok) {
        setDraft(result.data);
        setPolishNotes(notes);
        setSaved(false);
      } else {
        reply = { role: "assistant", text: "I built something, but it did not pass our safety checks. Please ask me to try again.", quickReplies: ["Try again"] };
      }
    }
    setMessages([...next, reply]);
  }

  async function useDraft() {
    if (existing && !window.confirm("This replaces your banner text, text sections and colours with this version. Your logo, banner photo, gallery, menu items and orders are kept. Continue?")) return;
    setSaving(true);
    setError("");
    const { error: saveError } = await supabase
      .from("websites")
      .upsert({ business_id: business.id, config: draft, updated_at: new Date().toISOString() }, { onConflict: "business_id" });
    setSaving(false);
    if (saveError) return setError("Error: " + saveError.message);
    setExisting(draft);
    setSaved(true);
  }

  function startOver() {
    if ((messages.length > 1 || draft) && !window.confirm("Start the conversation again? The draft on the right will be cleared.")) return;
    setMessages([GREETING[language]]);
    setDraft(null);
    setSaved(false);
    setError("");
  }

  const last = messages[messages.length - 1];
  const chips = !busy && last?.role === "assistant" ? last.quickReplies || [] : [];

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="lg:col-span-5">
        <InspirationPanel business={business} brief={inspiration} setBrief={setInspiration} />
      </div>
      <div className="flex flex-col rounded-3xl border border-sage-200 bg-white shadow-sm lg:col-span-2">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-amber-600" /> Website builder</p>
          <button onClick={startOver} className="inline-flex items-center gap-1 text-xs text-slate-600 hover:underline">
            <RotateCcw className="h-3.5 w-3.5" /> Start over
          </button>
        </div>

        <div ref={boxRef} className="h-[26rem] space-y-3 overflow-y-auto px-5 py-4 text-sm" aria-live="polite">
          {messages.map((m, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={"flex " + (m.role === "user" ? "justify-end" : "justify-start")}
            >
              <p className={"max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 " + (m.role === "user" ? "bg-forest-900 text-white" : "bg-cream text-slate-900")}>
                {m.text}
              </p>
            </motion.div>
          ))}
          {busy && (
            <div className="flex justify-start"><p className="rounded-2xl bg-cream px-4 py-3"><Dots /></p></div>
          )}
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-2 px-5 pb-3">
            {chips.map((c) => (
              <motion.button
                key={c}
                whileTap={{ scale: 0.95 }}
                onClick={() => send(c)}
                className="rounded-full border border-forest-700/30 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 hover:bg-sage-100"
              >
                {c}
              </motion.button>
            ))}
          </div>
        )}

        {error && <p className="px-5 pb-2 text-sm text-red-600">{error}</p>}

        <form
          onSubmit={(e) => { e.preventDefault(); send(input); }}
          className="flex items-end gap-2 border-t p-3"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
            rows={2}
            maxLength={600}
            disabled={busy}
            placeholder="Type your answer, or tap a button above"
            className="min-h-[3rem] flex-1 resize-none rounded-xl border border-sage-300 bg-cream px-3 py-2 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20 disabled:opacity-60"
          />
          <button disabled={busy || !input.trim()} aria-label="Send" className="grid h-11 w-11 place-items-center rounded-xl bg-amber-500 text-forest-950 hover:bg-amber-400 disabled:opacity-40">
            <Send className="h-5 w-5" />
          </button>
        </form>
      </div>

      <div className="space-y-3 lg:col-span-3">
        {draft ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">Your website draft</h2>
              <button
                onClick={useDraft}
                disabled={saving || saved}
                className="rounded-xl bg-forest-900 px-5 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : saved ? "Saved" : "Use this website"}
              </button>
              {saved && (
                <span className="text-sm text-green-700">
                  Saved. <Link to="/editor" className="underline">Open the editor</Link> to fine-tune it, or keep chatting to change it.
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">Nothing is saved until you click &quot;Use this website&quot;. Keep chatting to change the draft.</p>
            <DesignChecks site={draft} notes={polishNotes} />
            <div className="max-h-[34rem] overflow-y-auto rounded-3xl border border-sage-200 bg-white" style={{ transform: "translateZ(0)" }}>
              <SiteRenderer site={draft} products={products} />
            </div>
          </>
        ) : (
          <div className="grid h-full min-h-[18rem] place-items-center rounded-3xl border border-dashed border-sage-300 bg-white/60 p-8 text-center">
            <div className="max-w-xs space-y-3">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-forest-900 text-amber-400"><Sparkles className="h-6 w-6" /></span>
              <p className="font-semibold">Your website will appear here</p>
              <p className="text-sm text-slate-600">Answer a few questions on the left. I only use what you tell me, and I never make up prices or opening hours.</p>
              <button
                onClick={() => send(language === "ne" ? "भएको जानकारीले नै अहिले बनाइदिनुहोस्।" : "Just build it with what you know.")}
                disabled={busy}
                className="rounded-full border border-sage-300 bg-white px-4 py-2 text-sm font-medium hover:bg-sage-100 disabled:opacity-50"
              >
                Skip the questions and build now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MenuTab({ business }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [names, setNames] = useState(new Set());
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState(0);

  useEffect(() => {
    supabase
      .from("products")
      .select("name")
      .eq("business_id", business.id)
      .then(({ data }) => setNames(new Set((data || []).map((p) => p.name.trim().toLowerCase()))));
  }, [business.id, done]);

  async function readMenu() {
    setBusy(true);
    setError("");
    setDone(0);
    const res = await callBuilder({ business_id: business.id, mode: "menu", text });
    setBusy(false);
    if (res.error) return setError(res.error);
    const items = res.data.items || [];
    if (items.length === 0) return setError("I could not find any menu items in that text. Try pasting one item per line, like: Chicken Momo 180");
    setRows(
      items.map((it) => {
        const duplicate = names.has(it.name.trim().toLowerCase());
        return {
          name: it.name,
          price: it.price === null || it.price === undefined ? "" : String(it.price),
          category: it.category || "",
          description: it.description || "",
          include: !duplicate,
          duplicate,
        };
      })
    );
  }

  function update(i, field, value) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  const priceOk = (p) => p !== "" && Number.isFinite(Number(p)) && Number(p) >= 0;
  const chosen = rows.filter((r) => r.include);
  const problems = chosen.filter((r) => !r.name.trim() || !priceOk(r.price)).length;

  async function addItems() {
    setAdding(true);
    setError("");
    const { data: last } = await supabase
      .from("products")
      .select("sort_order")
      .eq("business_id", business.id)
      .order("sort_order", { ascending: false })
      .limit(1);
    const base = last && last.length > 0 ? last[0].sort_order + 1 : 0;
    const payload = chosen.map((r, i) => ({
      business_id: business.id,
      name: r.name.trim().slice(0, 100),
      price: Number(r.price),
      category: r.category.trim().slice(0, 60),
      description: r.description.trim().slice(0, 300),
      sort_order: base + i,
    }));
    const { error: insertError } = await supabase.from("products").insert(payload);
    setAdding(false);
    if (insertError) return setError("Error: " + insertError.message);
    setDone(payload.length);
    setRows([]);
    setText("");
  }

  const cell = "w-full rounded-lg border border-sage-300 bg-cream px-2 py-1.5 text-sm outline-none focus:border-forest-700";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-3 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 font-semibold"><UtensilsCrossed className="h-4 w-4 text-amber-600" /> Turn your menu into menu items</h2>
        <p className="text-sm text-slate-600">
          Paste your menu in any format (typed text or copied from a message). I will list the items, and you check and fix
          them before anything is added. I never make up prices: if one is missing, you fill it in.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          maxLength={6000}
          placeholder={"Snacks\nChicken Momo (half) Rs. 120\nChicken Momo (full) Rs. 220\n\nDrinks\nMasala Tea 50\nCold Coffee 220"}
          className="w-full rounded-xl border border-sage-300 bg-cream px-4 py-3 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20"
        />
        <button onClick={readMenu} disabled={busy || text.trim().length < 3} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-forest-950 hover:bg-amber-400 disabled:opacity-50">
          {busy ? "Reading your menu..." : "Read my menu"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {done > 0 && (
          <p className="flex items-center gap-2 text-sm text-green-700">
            <Check className="h-4 w-4" /> Added {done} item{done > 1 ? "s" : ""} to your menu. <Link to="/menu" className="underline">Open the menu</Link> to add photos.
          </p>
        )}
      </div>

      <AnimatePresence>
        {rows.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold">Check your {rows.length} items</h3>
              <p className="text-xs text-slate-500">Untick anything you do not want. Prices in Rs.</p>
            </div>
            <div className="space-y-2">
              {rows.map((r, i) => {
                const bad = r.include && !priceOk(r.price);
                return (
                  <div key={i} className={"grid grid-cols-[auto_1fr_5.5rem_auto] items-center gap-2 rounded-xl p-2 sm:grid-cols-[auto_2fr_6rem_1.2fr_auto] " + (r.include ? "" : "opacity-50")}>
                    <input type="checkbox" checked={r.include} onChange={(e) => update(i, "include", e.target.checked)} aria-label={"Add " + r.name} className="h-4 w-4 accent-forest-800" />
                    <input className={cell} value={r.name} maxLength={100} onChange={(e) => update(i, "name", e.target.value)} aria-label="Item name" />
                    <input
                      className={cell + (bad ? " !border-red-500 bg-red-50" : "")}
                      value={r.price}
                      inputMode="decimal"
                      placeholder="Price"
                      onChange={(e) => update(i, "price", e.target.value)}
                      aria-label={"Price for " + r.name}
                    />
                    <input className={cell + " hidden sm:block"} value={r.category} maxLength={60} placeholder="Category" onChange={(e) => update(i, "category", e.target.value)} aria-label="Category" />
                    <button onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} aria-label={"Remove " + r.name} className="rounded-lg p-1.5 text-slate-500 hover:bg-sage-100"><X className="h-4 w-4" /></button>
                    {r.duplicate && <p className="col-span-full pl-6 text-xs text-slate-500">Already on your menu, so it is unticked.</p>}
                  </div>
                );
              })}
            </div>
            {problems > 0 && <p className="text-sm text-red-600">{problems} item{problems > 1 ? "s need" : " needs"} a price or name before you can add them.</p>}
            <button onClick={addItems} disabled={adding || chosen.length === 0 || problems > 0} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">
              {adding ? "Adding..." : "Add " + chosen.length + " item" + (chosen.length === 1 ? "" : "s") + " to my menu"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AiBuilder() {
  const { business, ready } = useOutletContext();
  const [tab, setTab] = useState("build");
  const [language, setLanguage] = useState("en");
  const [existing, setExisting] = useState(null);
  const [products, setProducts] = useState([]);
  const [inspiration, setInspiration] = useState(null); // kept here so it survives switching tabs

  useEffect(() => {
    if (!business) return;
    supabase.from("websites").select("config").eq("business_id", business.id).maybeSingle().then(({ data }) => setExisting(data?.config || null));
    supabase
      .from("products")
      .select("id, name, description, price, category, image_url")
      .eq("business_id", business.id)
      .eq("is_available", true)
      .order("sort_order")
      .then(({ data }) => setProducts(data || []));
  }, [business]);

  if (!ready) return <p className="p-6 text-slate-600">Loading...</p>;
  if (!business) {
    return (
      <div className="p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to overview</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">AI builder</h1>
          <p className="text-sm text-slate-600">Tell me about {business.name}. I ask, you answer, and I build.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-slate-600">Website language</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm">
            <option value="en">English</option>
            <option value="ne">Nepali (नेपाली)</option>
          </select>
        </label>
      </div>

      <div className="inline-flex rounded-full border border-sage-200 bg-white p-1 text-sm" role="tablist">
        {[["build", "Build my website"], ["photos", "Import from photos"], ["menu", "Import typed menu"]].map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={"rounded-full px-4 py-1.5 font-medium transition " + (tab === key ? "bg-forest-900 text-white" : "text-slate-600 hover:bg-sage-100")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "build" && (
        <BuildTab
          business={business}
          existing={existing}
          setExisting={setExisting}
          products={products}
          language={language}
          inspiration={inspiration}
          setInspiration={setInspiration}
        />
      )}
      {tab === "photos" && <PhotoImportTab business={business} />}
      {tab === "menu" && <MenuTab business={business} />}
    </div>
  );
}