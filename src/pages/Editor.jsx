import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Globe } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { MAX_SECTIONS, validateSite } from "../templates/schema.js";
import {
  HOME, addPage, applyPlan, defaultPlan, movePage, neighbour, pageList, pageOf, removePage, renamePage, sectionShows, setPage as putOnPage,
} from "../templates/sitePages.js";
import PageTabs from "../components/editor/PageTabs.jsx";
import { SitePagesContext } from "../components/editor/SitePagesContext.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";
import LogoUploader from "../components/editor/LogoUploader.jsx";
import SectionFields from "../components/editor/SectionFields.jsx";
import SiteThemePicker from "../components/editor/SiteThemePicker.jsx";
import MapField from "../components/builder/MapField.jsx";
import SocialFields from "../components/editor/SocialFields.jsx";
import SectionOutline from "../components/builder/SectionOutline.jsx";
import WebsiteHistory from "../components/builder/WebsiteHistory.jsx";
import PreviewLink from "../components/builder/PreviewLink.jsx";
import { deleteFreedImages } from "../utils/imageUpload.js";
import { INDUSTRIES, INDUSTRY_IDS, industryInfo } from "../templates/industries.js";
import { PRODUCT_COLUMNS } from "../lib/products.js";
import { reorderSections, sectionKey, sectionKeys, studioError, studioStatus } from "../lib/websiteStudio.js";

const SECTION_LABEL = {
  hero: "Top banner",
  about: "Text section",
  itemList: "Item list",
  highlights: "Highlights",
  gallery: "Photo gallery",
  hours: "Opening hours",
  contact: "Contact section",
  services: "Services or programmes",
  steps: "Steps (process)",
  team: "Team or teachers",
  testimonials: "Reviews",
  faq: "Questions and answers",
  stats: "Key numbers",
  notices: "Notices and events",
  cta: "Call to action",
  enquiry: "Enquiry form",
  productGrid: "Item list with search",
  categoryTiles: "Category tiles",
  promoBanner: "Offer banner",
};

// Shop sections, offered to businesses that sell. Their items come from the products page; the starter text makes no claims.
// Only one item list and one set of tiles is useful, so those two can be added once.
const SHOP_SECTIONS = [
  {
    type: "productGrid",
    label: "+ Item list with search",
    once: true,
    make: (info) => ({ type: "productGrid", heading: info.itemsHeading, intro: "", search: true, filters: true }),
  },
  {
    type: "categoryTiles",
    label: "+ Category tiles",
    once: true,
    make: () => ({ type: "categoryTiles", heading: "Browse by category" }),
  },
  {
    type: "promoBanner",
    label: "+ Offer banner",
    once: false,
    make: (info) => ({
      type: "promoBanner",
      heading: "Write your offer here",
      text: "",
      buttonText: "See " + info.itemsNav.toLowerCase(),
      buttonLink: "#menu",
      imageUrl: "",
    }),
  },
];

// Sections the owner can add. Starter text is neutral on purpose, so nothing untrue gets published by accident.
const NEW_SECTIONS = [
  {
    label: "+ Text section",
    make: () => ({ type: "about", heading: "New section", body: "Write something here." }),
  },
  {
    label: "+ Highlights",
    make: () => ({
      type: "highlights",
      heading: "Why choose us",
      items: [
        { title: "First highlight", text: "Describe what makes it special." },
        { title: "Second highlight", text: "Describe what makes it special." },
        { title: "Third highlight", text: "Describe what makes it special." },
      ],
    }),
  },
  {
    label: "+ Photo gallery",
    make: () => ({ type: "gallery", heading: "Gallery", images: [] }),
  },
  {
    label: "+ Enquiry form",
    make: () => ({ type: "enquiry", heading: "Send us a message", note: "We usually reply within one day.", kind: "enquiry", subjectOptions: [], askPreferredTime: false }),
  },
  {
    label: "+ Services",
    make: () => ({ type: "services", heading: "Our services", intro: "", items: [{ title: "First service", description: "Describe it.", price: "" }] }),
  },
  {
    label: "+ Steps",
    make: () => ({ type: "steps", heading: "How it works", items: [{ title: "First step", text: "" }, { title: "Second step", text: "" }, { title: "Third step", text: "" }] }),
  },
  {
    label: "+ Team",
    make: () => ({ type: "team", heading: "Our team", members: [{ name: "Name", role: "Role", bio: "", photoUrl: "" }] }),
  },
  {
    label: "+ Reviews",
    make: () => ({ type: "testimonials", heading: "What people say", items: [{ quote: "Write a real customer's words here.", name: "Customer name", role: "" }] }),
  },
  {
    label: "+ Questions",
    make: () => ({ type: "faq", heading: "Frequently asked questions", items: [{ question: "Your first question?", answer: "Write the answer." }] }),
  },
  {
    label: "+ Key numbers",
    make: () => ({ type: "stats", heading: "", items: [{ value: "10+", label: "Years of experience" }] }),
  },
  {
    label: "+ Notices",
    make: () => ({ type: "notices", heading: "Notices and events", items: [{ date: "", title: "First notice", text: "" }] }),
  },
  {
    label: "+ Call to action",
    make: () => ({ type: "cta", heading: "Ready to get started?", text: "", buttonText: "Contact us", buttonLink: "#contact" }),
  },
  {
    label: "+ Opening hours",
    make: () => ({
      type: "hours",
      heading: "Opening hours",
      rows: [{ day: "Every day", time: "Enter time" }],
    }),
  },
];

const inputCls = "w-full border rounded-md px-3 py-2 text-sm";

function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function friendly(err) {
  const idx = err.indexOf(": ");
  if (idx < 0) return err;
  const path = err.slice(0, idx).split(".");
  const msg = err.slice(idx + 2);
  if (path[0] === "pages") return "Page " + (Number(path[1]) + 2) + ": " + msg;
  if (path[0] === "sections" && path.length >= 3) {
    return "Section " + (Number(path[1]) + 1) + " (" + path.slice(2).join(" ") + "): " + msg;
  }
  return path.join(" ") + ": " + msg;
}

// Preview sizes. A preview wider than the column is scaled down, so the layout is the real one for that screen.
const DEVICES = [
  ["desktop", "Desktop", 1280],
  ["tablet", "Tablet", 768],
  ["mobile", "Mobile", 390],
];

const STATUS_TONE = {
  warn: "bg-amber-100 text-amber-800",
  info: "bg-blue-100 text-blue-800",
  good: "bg-green-100 text-green-800",
  neutral: "bg-slate-100 text-slate-700",
};

function sectionLabel(s) {
  const name = SECTION_LABEL[s.type] || s.type;
  return s.heading ? name + ": " + s.heading : name;
}

export default function Editor() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [website, setWebsite] = useState(null);
  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState("");
  // What visitors see, exactly as stored. Throwing away a draft saves this back.
  const [live, setLive] = useState(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [previewToken, setPreviewToken] = useState(null);
  // One key per section, so a section keeps its identity while it moves.
  const [keys, setKeys] = useState([]);
  const [historyKey, setHistoryKey] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [frame, setFrame] = useState(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState([]);
  const [tab, setTab] = useState("edit");
  const [page, setPage] = useState(HOME); // the page being edited; the preview shows the same one
  const [anchor, setAnchor] = useState("");
  const [device, setDevice] = useState("desktop");

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("memberships")
        .select("businesses(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (error) {
        setMessage("Error: " + error.message);
        return setLoading(false);
      }
      if (data.length > 0 && data[0].businesses) {
        const b = data[0].businesses;
        setBusiness(b);
        const siteRes = await supabase
          .from("websites")
          .select("id, is_published, config, draft_config, preview_token")
          .eq("business_id", b.id)
          .maybeSingle();
        if (siteRes.error) setMessage("Error: " + studioError(siteRes.error, "Could not load your website. Please reload the page."));
        if (siteRes.data) {
          const row = siteRes.data;
          setWebsite({ id: row.id, is_published: row.is_published });
          setLive(row.config);
          setHasDraft(row.draft_config != null);
          setPreviewToken(row.preview_token || null);
          // The editor shows the saved draft, or the live website when there is no draft.
          // Fill in defaults for settings added after this website was saved (industry, button style...).
          const working = row.draft_config ?? row.config;
          const checked = validateSite(working);
          const loaded = checked.ok ? checked.data : working;
          setConfig(loaded);
          setSaved(JSON.stringify(loaded));
          setKeys(sectionKeys(loaded.sections?.length || 0));
          setPage((p) => (pageList(loaded).some((x) => x.slug === p) ? p : HOME));
        }
        const prodRes = await supabase
          .from("products")
          .select(PRODUCT_COLUMNS)
          .eq("business_id", b.id)
          .eq("is_available", true)
          .order("sort_order")
          .order("created_at");
        if (prodRes.data) setProducts(prodRes.data);
      }
      setLoading(false);
    }
    load();
  }, [user.id, reloadKey]);

  // Scale wide previews down to the column's width.
  useEffect(() => {
    if (!frame || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width));
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frame]);

  const dirty = config !== null && JSON.stringify(config) !== saved;

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function setGroup(group, field, value) {
    setConfig((c) => ({ ...c, [group]: { ...c[group], [field]: value } }));
  }
  function setSection(i, field, value) {
    setConfig((c) => ({
      ...c,
      sections: c.sections.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)),
    }));
  }
  // Sections and their keys always change together.
  function moveSection(i, dir) {
    const j = neighbour(config.sections, i, dir);
    if (j === -1) return;
    const swap = (list) => list.map((x, n) => (n === i ? list[j] : n === j ? list[i] : x));
    setConfig((c) => ({ ...c, sections: swap(c.sections) }));
    setKeys(swap);
  }
  // nextKeys: the keys of the open page in their new order. Sections of other pages keep their places.
  function reorder(pageKeys) {
    const next_ = [...pageKeys];
    const nextKeys = keys.map((k, i) => (pageOf(config.sections[i]) === page ? next_.shift() : k));
    const next = reorderSections(config.sections, keys, nextKeys);
    if (!next) return;
    setConfig((c) => ({ ...c, sections: next }));
    setKeys(nextKeys);
  }
  function removeSection(i) {
    if (!window.confirm("Remove this section from your website?")) return;
    setConfig((c) => ({ ...c, sections: c.sections.filter((_, idx) => idx !== i) }));
    setKeys((k) => k.filter((_, idx) => idx !== i));
  }
  function addSection(section) {
    if (config.sections.length >= MAX_SECTIONS) return setMessage("Error: A website can have " + MAX_SECTIONS + " sections.");
    // Insert before the contact section of this page if there is one.
    const at = config.sections.findIndex((s) => s.type === "contact" && pageOf(s) === page);
    const pos = at === -1 ? config.sections.length : at;
    const key = sectionKey();
    setConfig((c) => ({ ...c, sections: [...c.sections.slice(0, pos), putOnPage(section, page), ...c.sections.slice(pos)] }));
    setKeys((k) => [...k.slice(0, pos), key, ...k.slice(pos)]);
  }
  function changePage(i, slug) {
    setConfig((c) => ({ ...c, sections: c.sections.map((s, n) => (n === i ? putOnPage(s, slug) : s)) }));
  }
  function openPage(slug, spot = "") {
    setPage(slug);
    setAnchor(spot);
  }
  function addNewPage(title) {
    const next = addPage(config, title);
    setConfig(next);
    openPage(next.pages[next.pages.length - 1].slug);
  }
  function removeThisPage(slug) {
    if (!window.confirm("Remove this page? Its sections move to Home, so nothing you wrote is lost.")) return;
    setConfig((c) => removePage(c, slug));
    openPage(HOME);
  }
  function planPages() {
    const info = industryInfo(config.industry);
    const list = info.ordering || products.length > 0 ? { type: "productGrid", heading: info.itemsHeading, intro: "", search: true, filters: true } : null;
    const next = applyPlan(config, defaultPlan(config.industry), list);
    setConfig(next);
    setKeys(sectionKeys(next.sections.length));
    setMessage("Pages made. Look at the preview, then save.");
  }
  function jumpTo(key) {
    document.getElementById("section-" + key)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /** Saves the changes as a draft (visitors do not see it yet). Returns true when it is saved. */
  async function handleSave() {
    setMessage("");
    setErrors([]);
    const result = validateSite(config);
    if (!result.ok) {
      setErrors(result.errors.map(friendly));
      return false;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc("save_website_draft", { p_business_id: business.id, p_config: result.data });
    setSaving(false);
    if (error) {
      setMessage("Error: " + studioError(error, "Could not save. Please try again."));
      return false;
    }
    deleteFreedImages(data?.freed_images);
    setConfig(result.data);
    setSaved(JSON.stringify(result.data));
    setHasDraft(Boolean(data?.has_draft));
    setMessage(!website.is_published ? "Saved." : data?.has_draft ? "Draft saved. Visitors still see the published version." : "Saved. It is the same as your live website.");
    return true;
  }

  // Saves any changes first, so visitors get exactly what the editor shows.
  async function handlePublish() {
    if (dirty && !(await handleSave())) return;
    setPublishing(true);
    const { data, error } = await supabase.rpc("publish_website", { p_business_id: business.id });
    setPublishing(false);
    if (error) return setMessage("Error: " + studioError(error, "Could not publish. Please try again."));
    deleteFreedImages(data?.freed_images);
    setWebsite((w) => ({ ...w, is_published: true }));
    setHasDraft(false);
    setReloadKey((k) => k + 1);
    setHistoryKey((k) => k + 1);
    setMessage("Published! Visitors now see this version.");
  }

  async function handleDiscard() {
    if (!window.confirm("Throw away the changes you have not published? The editor goes back to what visitors see now.")) return;
    setSaving(true);
    setMessage("");
    // Saving the live website as the draft clears the draft.
    const { data, error } = await supabase.rpc("save_website_draft", { p_business_id: business.id, p_config: live });
    setSaving(false);
    if (error) return setMessage("Error: " + studioError(error, "Could not throw the changes away. Please try again."));
    deleteFreedImages(data?.freed_images);
    setReloadKey((k) => k + 1);
    setMessage("Changes thrown away. The editor shows your live website.");
  }

  function handleRestored(result) {
    deleteFreedImages(result?.freed_images);
    setReloadKey((k) => k + 1);
    setHistoryKey((k) => k + 1);
    setMessage(result?.is_published === false ? "Version restored. Publish when you want visitors to see it." : "Version restored. Visitors see it now.");
  }

  const status = studioStatus({ dirty, hasDraft, isPublished: Boolean(website?.is_published) });
  const deviceWidth = DEVICES.find(([key]) => key === device)?.[2] || 1280;
  const fit = frameWidth > 0 && frameWidth < deviceWidth ? frameWidth / deviceWidth : 1;

  if (loading) return <p className="p-6">Loading...</p>;

  const pages = config ? pageList(config) : [];
  const here = config ? config.sections.map((s, i) => ({ s, i, key: keys[i] ?? String(i) })).filter((x) => pageOf(x.s) === page) : [];

  if (!business || !website || !config) {
    return (
      <main className="min-h-screen bg-slate-50 p-6 space-y-2">
        <p>{message || "You need a business and a website first. Create them on the dashboard."}</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="surface-solid sticky top-16 z-20 bg-white border-b px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link to="/dashboard" className="text-sm underline">&larr; Dashboard</Link>
          <h1 className="font-bold">Website editor</h1>
          <span className={"text-xs rounded-full px-2 py-0.5 " + STATUS_TONE[status.tone]}>{status.label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {message && (
            <span role="status" className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</span>
          )}
          {website.is_published && (
            <a href={"/s/" + business.slug} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm underline">
              View live site <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || publishing || !dirty}
            className="min-h-11 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : !dirty ? "Saved" : website.is_published ? "Save draft" : "Save"}
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving || publishing || (website.is_published && !dirty && !hasDraft)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50"
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            {publishing ? "Publishing..." : dirty ? "Save and publish" : !website.is_published ? "Publish" : hasDraft ? "Publish changes" : "Published"}
          </button>
        </div>
      </header>

      <div className="lg:hidden flex gap-2 p-3">
        {[["edit", "Edit"], ["preview", "Preview"]].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={"px-4 py-1 rounded-md text-sm border " + (tab === key ? "bg-slate-900 text-white" : "bg-white")}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6 p-4">
        {/* min-w-0: a wide preview must never widen its column; it is scaled down to fit instead. */}
        <div className={(tab === "edit" ? "block" : "hidden") + " min-w-0 lg:block space-y-5"}>
          {website.is_published && (
            <p className="text-sm bg-blue-100 text-blue-800 rounded-md p-3">
              Your website is live. Changes are saved as a draft first: visitors see them only after you click Publish changes.
              To take the website offline, use <Link to="/settings" className="font-semibold underline">Settings</Link>.
            </p>
          )}
          {errors.length > 0 && (
            <div className="bg-red-50 border border-red-300 rounded-md p-3">
              <p className="font-semibold text-red-700 text-sm">Please fix these before saving:</p>
              <ul className="list-disc ml-5 text-sm text-red-700 mt-1">
                {errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}

          <section className="bg-white border rounded-xl p-5 space-y-5">
            <h2 className="font-semibold">Publishing</h2>
            {hasDraft && website.is_published && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-blue-50 p-3 text-sm text-blue-900">
                <p className="flex-1">You have saved changes that are not live yet.</p>
                <button type="button" onClick={handleDiscard} disabled={saving || publishing || dirty} className="font-medium underline disabled:opacity-50">
                  Throw these changes away
                </button>
              </div>
            )}
            <PreviewLink businessId={business.id} token={previewToken} onChange={setPreviewToken} />
            <div className="border-t pt-4">
              <WebsiteHistory
                businessId={business.id}
                refreshKey={historyKey}
                products={products}
                isPublished={website.is_published}
                disabled={dirty || saving || publishing}
                onRestored={handleRestored}
              />
            </div>
          </section>

          <section className="bg-white border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold">Brand</h2>
            <Field label="Business name">
              <input className={inputCls} maxLength={80} value={config.brand.name} onChange={(e) => setGroup("brand", "name", e.target.value)} />
            </Field>
            <div className="space-y-1">
              <span className="text-sm font-medium">Logo (optional)</span>
              <LogoUploader
                businessId={business.id}
                value={config.brand.logoUrl || ""}
                onChange={(url) => setGroup("brand", "logoUrl", url)}
              />
            </div>
            <Field label="Tagline (short line under the name)">
              <input className={inputCls} maxLength={160} value={config.brand.tagline} onChange={(e) => setGroup("brand", "tagline", e.target.value)} />
            </Field>
          </section>

          <section className="bg-white border rounded-xl p-5 space-y-4">
            <Field label="What kind of website is this?" hint="Shops and restaurants get a cart. Schools and consultancies get enquiries instead.">
              <select className={inputCls} value={config.industry} onChange={(e) => setConfig((c) => ({ ...c, industry: e.target.value }))}>
                {INDUSTRY_IDS.map((id) => (
                  <option key={id} value={id}>{INDUSTRIES[id].label}</option>
                ))}
              </select>
            </Field>
            <h2 className="font-semibold border-t pt-4">Theme</h2>
            <p className="text-xs text-slate-500">Pick a ready-made look, then fine-tune the colours below if you like.</p>
            <SiteThemePicker theme={config.theme} onChange={(patch) => setConfig((c) => ({ ...c, theme: { ...c.theme, ...patch } }))} />
            <div className="flex gap-6 border-t pt-4">
              <Field label="Main colour">
                <input type="color" className="h-10 w-16 border rounded-md" value={config.theme.primaryColor} onChange={(e) => setConfig((c) => ({ ...c, theme: { ...c.theme, primaryColor: e.target.value, preset: "" } }))} />
              </Field>
              <Field label="Highlight colour">
                <input type="color" className="h-10 w-16 border rounded-md" value={config.theme.accentColor} onChange={(e) => setConfig((c) => ({ ...c, theme: { ...c.theme, accentColor: e.target.value, preset: "" } }))} />
              </Field>
            </div>
            <Field label="Font style">
              <select className={inputCls} value={config.theme.fontStyle} onChange={(e) => setGroup("theme", "fontStyle", e.target.value)}>
                <option value="modern">Modern</option>
                <option value="classic">Classic</option>
                <option value="friendly">Friendly</option>
              </select>
            </Field>
          </section>

          <PageTabs
            pages={pages}
            current={page}
            address={"/s/" + business.slug}
            empty={!here.some((x) => sectionShows(x.s, products))}
            canPlan={pages.length === 1 && config.sections.length >= 4}
            onPick={openPage}
            onAdd={addNewPage}
            onRename={(slug, title) => setConfig((c) => renamePage(c, slug, title))}
            onMove={(slug, dir) => setConfig((c) => movePage(c, slug, dir))}
            onRemove={removeThisPage}
            onPlan={planPages}
          />

          <SitePagesContext.Provider value={pages}>
          <section className="space-y-3">
            <h2 className="font-semibold">{pages.length > 1 ? "Sections on " + (pages.find((p) => p.slug === page)?.title || "this page") : "Sections"}</h2>
            <div className="space-y-2 rounded-xl border bg-white p-3">
              <p className="text-xs text-slate-500">Page order. Drag a row by its handle or use the arrows. Click a name to edit that section.</p>
              <SectionOutline keys={here.map((x) => x.key)} labels={here.map((x) => sectionLabel(x.s))} onReorder={reorder} onMove={(n, dir) => moveSection(here[n].i, dir)} onJump={jumpTo} />
            </div>
            {here.map(({ s, i, key }, n) => (
              <div key={key} id={"section-" + key} className="scroll-mt-40 bg-white border rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">{n + 1}. {SECTION_LABEL[s.type] || s.type}</p>
                  <div className="flex gap-3 text-sm">
                    <button type="button" disabled={n === 0} onClick={() => moveSection(i, -1)} className="underline disabled:opacity-30">Up</button>
                    <button type="button" disabled={n === here.length - 1} onClick={() => moveSection(i, 1)} className="underline disabled:opacity-30">Down</button>
                    <button type="button" disabled={page === HOME && here.length <= 1} onClick={() => removeSection(i)} className="underline text-red-600 disabled:opacity-30">Remove</button>
                  </div>
                </div>
                {pages.length > 1 && (
                  <label className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">On page</span>
                    <select className="min-h-11 rounded-md border bg-white px-3 text-sm disabled:opacity-50" value={page} disabled={page === HOME && here.length <= 1} onChange={(e) => changePage(i, e.target.value)}>
                      {pages.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
                    </select>
                  </label>
                )}
                <SectionFields s={s} i={i} setSection={setSection} businessId={business.id}
                  hasEnquiry={config.sections.some((x) => x.type === "enquiry")} hasProducts={products.length > 0} />
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {NEW_SECTIONS.map((n) => (
                <button
                  key={n.label}
                  type="button"
                  onClick={() => addSection(n.make())}
                  className="border rounded-md px-3 py-2 text-sm bg-white"
                >
                  {n.label}
                </button>
              ))}
              {industryInfo(config.industry).ordering &&
                SHOP_SECTIONS.map((n) => {
                  const added = n.once && config.sections.some((x) => x.type === n.type);
                  return (
                    <button
                      key={n.label}
                      type="button"
                      disabled={added}
                      title={added ? "Your website already has this section." : undefined}
                      onClick={() => addSection(n.make(industryInfo(config.industry)))}
                      className="border rounded-md px-3 py-2 text-sm bg-white disabled:opacity-40"
                    >
                      {n.label}
                    </button>
                  );
                })}
            </div>
            <p className="text-xs text-slate-500">
              Your products, menu or programmes are managed on the <Link to="/menu" className="underline">Menu page</Link>.{" "}
              {config.sections.some((x) => x.type === "productGrid")
                ? "They appear in your item list section."
                : industryInfo(config.industry).ordering
                  ? "They appear before the contact section, unless you add an item list with search."
                  : "They appear before the contact section."}
            </p>
          </section>
          </SitePagesContext.Provider>

          <section className="bg-white border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold">Contact details</h2>
            <Field label="Phone">
              <input className={inputCls} maxLength={30} value={config.contact.phone} onChange={(e) => setGroup("contact", "phone", e.target.value)} />
            </Field>
            <Field label="WhatsApp number" hint="With country code and no spaces, for example 9779812345678. Leave empty to hide the WhatsApp button.">
              <input className={inputCls} maxLength={30} value={config.contact.whatsapp} onChange={(e) => setGroup("contact", "whatsapp", e.target.value)} />
            </Field>
            <Field label="Email">
              <input className={inputCls} maxLength={100} value={config.contact.email} onChange={(e) => setGroup("contact", "email", e.target.value)} />
            </Field>
            <Field label="Address">
              <input className={inputCls} maxLength={200} value={config.contact.address} onChange={(e) => setGroup("contact", "address", e.target.value)} />
            </Field>
            <MapField value={config.contact.mapUrl ?? ""} onChange={(v) => setGroup("contact", "mapUrl", v)} inputCls={inputCls} />
            <div className="space-y-2 border-t pt-4">
              <h3 className="text-sm font-semibold">Social media</h3>
              <p className="text-xs text-slate-500">Shown as icons in your contact section and footer.</p>
              <SocialFields contact={config.contact} onChange={(kind, v) => setGroup("contact", kind, v)} inputCls={inputCls} />
            </div>
          </section>

          <section className="bg-white border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold">Search engines (Google)</h2>
            <Field label="Page title">
              <input className={inputCls} maxLength={70} value={config.seo.title} onChange={(e) => setGroup("seo", "title", e.target.value)} />
            </Field>
            <Field label="Short description">
              <textarea className={inputCls} rows={2} maxLength={160} value={config.seo.description} onChange={(e) => setGroup("seo", "description", e.target.value)} />
            </Field>
          </section>
        </div>

        <div className={(tab === "preview" ? "block" : "hidden") + " min-w-0 lg:block lg:sticky lg:top-38 lg:self-start space-y-3"}>
          <div className="flex flex-wrap items-center gap-2">
            {DEVICES.map(([key, label, width]) => (
              <button
                key={key}
                type="button"
                aria-pressed={device === key}
                onClick={() => setDevice(key)}
                className={"px-3 py-1 rounded-md text-sm border " + (device === key ? "bg-slate-900 text-white" : "bg-white")}
              >
                {label} <span className="sr-only">({width} pixels wide)</span>
              </button>
            ))}
            <span className="text-xs text-slate-500">
              Preview of your changes{fit < 1 ? ", shown at " + Math.round(fit * 100) + "% size" : ""}
            </span>
          </div>
          <div ref={setFrame} className="max-h-[75vh] overflow-y-auto overflow-x-hidden border rounded-xl bg-slate-200">
            <div
              className="mx-auto bg-white"
              style={{ width: deviceWidth + "px", maxWidth: fit < 1 ? "none" : "100%", zoom: fit, transform: "translateZ(0)" }}
            >
              <SiteRenderer site={config} products={products} page={page} anchor={anchor} onPage={openPage} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}