import { PageSkeleton } from "../components/ui/Skeleton.jsx";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { AnimatePresence, motion } from "motion/react";
import { Camera, FileText, Sparkles, UtensilsCrossed, Check, X } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { callBuilder } from "../lib/aiBuilderApi.js";
import { PRODUCT_COLUMNS } from "../lib/products.js";
import AiOrb from "../components/ui/AiOrb.jsx";
import BuildWorkspace from "../components/ai/BuildWorkspace.jsx";
import PhotoImportTab from "../components/ai/PhotoImportTab.jsx";

// Kept here for older imports; the code lives in src/templates/assembleSite.js.
export { assemble } from "../templates/assembleSite.js";

const TABS = [
  { id: "build", label: "Build website", icon: Sparkles },
  { id: "photos", label: "Products from photos", icon: Camera },
  { id: "menu", label: "Paste a menu", icon: FileText },
];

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
  const { business, ready } = useShell();
  const [tab, setTab] = useState("build");
  const [language, setLanguage] = useState("en");
  const [existing, setExisting] = useState(null);
  const [products, setProducts] = useState([]);
  const [inspiration, setInspiration] = useState(null); // kept here so it survives switching tabs

  const loadProducts = useCallback(() => {
    if (!business) return;
    supabase
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("business_id", business.id)
      .eq("is_available", true)
      .order("sort_order")
      .then(({ data }) => setProducts(data || []));
  }, [business]);

  useEffect(() => {
    if (!business) return;
    // The working copy: the saved draft, or the live website when there is no draft.
    supabase.from("websites").select("config, draft_config").eq("business_id", business.id).maybeSingle()
      .then(({ data }) => setExisting(data ? data.draft_config ?? data.config : null));
    loadProducts();
  }, [business, loadProducts]);

  if (!ready) return <PageSkeleton />;
  if (!business) {
    return (
      <div className="p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to overview</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 sm:p-6">
      <div className="glass flex flex-wrap items-center gap-3 rounded-2xl px-3 py-2 shadow-sm">
        <p className="flex items-center gap-2 pr-2 font-semibold">
          <AiOrb className="h-8 w-8" still /> AI builder
        </p>
        <div className="inline-flex rounded-xl bg-white/60 p-1 text-sm" role="tablist" aria-label="AI builder tools">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className="relative rounded-lg px-3 py-1.5 font-medium"
            >
              {tab === t.id && (
                <motion.span layoutId="ai-tab-pill" className="absolute inset-0 rounded-lg bg-forest-900 shadow" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
              )}
              <span className={"relative flex items-center gap-1.5 " + (tab === t.id ? "text-white" : "text-slate-600")}>
                <t.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
              </span>
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <span className="hidden text-slate-600 sm:inline">Language</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded-xl border border-sage-300 bg-white/80 px-3 py-1.5 text-sm">
            <option value="en">English</option>
            <option value="ne">नेपाली</option>
          </select>
        </label>
      </div>

      {/* The builder stays mounted while hidden, so the chat and draft survive a visit to another tab. */}
      <div hidden={tab !== "build"}>
        <BuildWorkspace
          business={business}
          existing={existing}
          setExisting={setExisting}
          products={products}
          reloadProducts={loadProducts}
          language={language}
          inspiration={inspiration}
          setInspiration={setInspiration}
        />
      </div>
      <AnimatePresence mode="wait">
        {tab !== "build" && (
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {tab === "photos" && <PhotoImportTab business={business} onAdded={loadProducts} />}
            {tab === "menu" && <MenuTab business={business} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
