import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { validateSite } from "../templates/schema.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";
import { studioError } from "../lib/websiteStudio.js";
import { deleteFreedImages } from "../utils/imageUpload.js";

const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const hex = (v, d) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);

// These sections are not written by the AI, so they are carried over from the current website.
const KEEP_TYPES = ["highlights", "gallery", "hours", "itemList"];

function whatsappNumber(phone) {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("9")) return "977" + d;
  if (d.startsWith("977") && d.length === 13) return d;
  return "";
}

// The AI only supplies text and colours. Names, contact details and links come from the profile.
function assemble(ai, business, existing) {
  const wa = whatsappNumber(business.phone);
  const name = clip(business.name, 80) || "My Business";
  const oldSections = Array.isArray(existing?.sections) ? existing.sections : [];
  const oldHero = oldSections.find((s) => s.type === "hero");
  const kept = oldSections.filter((s) => KEEP_TYPES.includes(s.type)).slice(0, 15);

  const sections = [
    {
      type: "hero",
      heading: clip(ai.hero?.heading, 120) || "Welcome to " + name,
      subheading: clip(ai.hero?.subheading, 300),
      buttonText: clip(ai.hero?.buttonText, 40) || (wa ? "Order on WhatsApp" : "Contact us"),
      buttonLink: wa ? "https://wa.me/" + wa : "#contact",
      imageUrl: oldHero?.imageUrl || "",
    },
    {
      type: "about",
      heading: clip(ai.about?.heading, 120) || "About Us",
      body: clip(ai.about?.body, 2000) || clip(business.description, 2000) || "Welcome to " + name + ".",
    },
  ];
  if (Array.isArray(ai.extraSections)) {
    for (const s of ai.extraSections.slice(0, 2)) {
      const heading = clip(s?.heading, 120);
      const body = clip(s?.body, 2000);
      if (heading && body) sections.push({ type: "about", heading, body });
    }
  }
  sections.push(...kept);
  sections.push({
    type: "contact",
    heading: "Visit Us",
    note: clip(ai.contactNote, 300),
  });

  const fontOk = ["modern", "classic", "friendly"].includes(ai.theme?.fontStyle);
  return {
    brand: {
      name,
      logoUrl: existing?.brand?.logoUrl || "",
      tagline: clip(ai.tagline, 160),
    },
    theme: {
      primaryColor: hex(ai.theme?.primaryColor, "#0f172a"),
      accentColor: hex(ai.theme?.accentColor, "#38bdf8"),
      fontStyle: fontOk ? ai.theme.fontStyle : "friendly",
    },
    seo: {
      title: clip(ai.seo?.title, 70) || name,
      description: clip(ai.seo?.description, 160),
    },
    contact: {
      phone: clip(business.phone, 30),
      whatsapp: wa,
      email: existing?.contact?.email || "",
      address: clip(business.location, 200),
    },
    sections,
  };
}

export default function AiWriter() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [existing, setExisting] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [instructions, setInstructions] = useState("");
  const [language, setLanguage] = useState("en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("memberships")
        .select("businesses(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (data && data.length > 0 && data[0].businesses) {
        const b = data[0].businesses;
        setBusiness(b);
        // The working copy: the saved draft, or the live website when there is no draft.
        const siteRes = await supabase.from("websites").select("config, draft_config").eq("business_id", b.id).maybeSingle();
        if (siteRes.data) setExisting(siteRes.data.draft_config ?? siteRes.data.config);
        const prodRes = await supabase
          .from("products")
          .select("id, name, description, price, category, image_url")
          .eq("business_id", b.id)
          .eq("is_available", true)
          .order("sort_order")
          .order("created_at");
        if (prodRes.data) setProducts(prodRes.data);
      }
      setLoading(false);
    }
    load();
  }, [user.id]);

  async function generate() {
    setError("");
    setSaved(false);
    setBusy(true);
    const { data, error: fnError } = await supabase.functions.invoke("generate-site", {
      body: { business_id: business.id, instructions, language },
    });
    if (fnError) {
      let msg = "Could not reach the AI. Please try again.";
      try {
        const body = await fnError.context.json();
        if (body?.error) msg = body.error;
      } catch {
        /* keep the default message */
      }
      setBusy(false);
      return setError(msg);
    }
    const config = assemble(data?.ai || {}, business, existing);
    const result = validateSite(config);
    setBusy(false);
    if (!result.ok) {
      return setError("The AI answer did not pass our safety checks. Please try again.");
    }
    setDraft(result.data);
  }

  async function useDraft() {
    if (
      existing &&
      !window.confirm(
        "This replaces your banner text, text sections and colours with the AI version. " +
          "Your logo, banner photo, gallery, highlights, opening hours, menu and orders are kept. Continue?"
      )
    ) {
      return;
    }
    setSaving(true);
    setError("");
    // Saved as a draft: visitors see it only after the owner publishes it in the editor.
    const { data, error: saveError } = await supabase.rpc("save_website_draft", { p_business_id: business.id, p_config: draft });
    setSaving(false);
    if (saveError) return setError("Error: " + studioError(saveError, "Could not save. Please try again."));
    deleteFreedImages(data?.freed_images);
    setExisting(draft);
    setSaved(true);
  }

  if (loading) return <p className="p-6">Loading...</p>;

  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6 space-y-2">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Write my website with AI</h1>
          <Link to="/dashboard" className="text-sm underline">&larr; Dashboard</Link>
        </header>

        <section className="bg-white border rounded-xl p-6 space-y-4 max-w-xl">
          <p className="text-sm text-slate-600">
            The AI uses your saved profile: <b>{business.name}</b>, {business.business_type}
            {business.location ? ", " + business.location : ""}. Update the profile on the dashboard first if it is out of date.
          </p>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Anything else the AI should know (optional)</span>
            <textarea
              className="w-full border rounded-md px-3 py-2 text-sm"
              rows={3}
              maxLength={600}
              placeholder="For example: famous for buff momo, family friendly, open for breakfast"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Language</span>
            <select className="w-full border rounded-md px-3 py-2 text-sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="en">English</option>
              <option value="ne">Nepali (नेपाली)</option>
            </select>
          </label>
          <button
            onClick={generate}
            disabled={busy}
            className="bg-slate-900 text-white rounded-md px-4 py-2 disabled:opacity-50"
          >
            {busy ? "Writing your website... (about 10 seconds)" : draft ? "Try again" : "Write my website"}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <p className="text-xs text-slate-500">
            Nothing is saved until you click &quot;Use this website&quot;. Your photos, gallery, highlights and opening hours are kept.
            Always read the text and fix any mistakes, especially in Nepali.
          </p>
        </section>

        {draft && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">Preview</h2>
              <button
                onClick={useDraft}
                disabled={saving || saved}
                className="bg-green-700 text-white rounded-md px-4 py-2 text-sm disabled:opacity-50"
              >
                {saving ? "Saving..." : saved ? "Saved" : "Use this website"}
              </button>
              {saved && (
                <span className="text-sm text-green-700">
                  Saved as a draft. <Link to="/editor" className="underline">Open the editor</Link> to check it and publish.
                </span>
              )}
            </div>
            <div className="max-h-[75vh] overflow-y-auto border rounded-xl bg-white" style={{ transform: "translateZ(0)" }}>
              <SiteRenderer site={draft} products={products} />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}