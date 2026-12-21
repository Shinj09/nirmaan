import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Globe } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { validateSite } from "../templates/schema.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";
import LogoUploader from "../components/editor/LogoUploader.jsx";
import SectionFields from "../components/editor/SectionFields.jsx";
import SiteThemePicker from "../components/editor/SiteThemePicker.jsx";
import SocialFields from "../components/editor/SocialFields.jsx";
import { deleteBusinessImage } from "../utils/imageUpload.js";
import { INDUSTRIES, INDUSTRY_IDS } from "../templates/industries.js";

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
};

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
  if (path[0] === "sections" && path.length >= 3) {
    return "Section " + (Number(path[1]) + 1) + " (" + path.slice(2).join(" ") + "): " + msg;
  }
  return path.join(" ") + ": " + msg;
}

// Every uploaded photo used by a website (logo, banner photo, gallery photos).
function collectImageUrls(config) {
  const urls = new Set();
  if (!config) return urls;
  if (config.brand?.logoUrl) urls.add(config.brand.logoUrl);
  for (const s of config.sections || []) {
    if ((s.type === "hero" || s.type === "about") && s.imageUrl) urls.add(s.imageUrl);
    if (s.type === "team") {
      for (const m of s.members || []) {
        if (m.photoUrl) urls.add(m.photoUrl);
      }
    }
    if (s.type === "gallery") {
      for (const im of s.images || []) {
        if (im.url) urls.add(im.url);
      }
    }
  }
  return urls;
}

export default function Editor() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [website, setWebsite] = useState(null);
  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState("");
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState([]);
  const [tab, setTab] = useState("edit");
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
          .select("id, is_published, config")
          .eq("business_id", b.id)
          .maybeSingle();
        if (siteRes.data) {
          setWebsite({ id: siteRes.data.id, is_published: siteRes.data.is_published });
          // Fill in defaults for settings added after this website was saved (industry, button style...).
          const checked = validateSite(siteRes.data.config);
          const loaded = checked.ok ? checked.data : siteRes.data.config;
          setConfig(loaded);
          setSaved(JSON.stringify(loaded));
        }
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
  function moveSection(i, dir) {
    setConfig((c) => {
      const j = i + dir;
      if (j < 0 || j >= c.sections.length) return c;
      const next = [...c.sections];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...c, sections: next };
    });
  }
  function removeSection(i) {
    if (!window.confirm("Remove this section from your website?")) return;
    setConfig((c) => ({ ...c, sections: c.sections.filter((_, idx) => idx !== i) }));
  }
  function addSection(section) {
    setConfig((c) => {
      if (c.sections.length >= 24) return c;
      // Insert before the contact section if there is one.
      const at = c.sections.findIndex((s) => s.type === "contact");
      const next = [...c.sections];
      next.splice(at === -1 ? next.length : at, 0, section);
      return { ...c, sections: next };
    });
  }

  /** Saves the website. Returns true when it is saved (or there was nothing to save). */
  async function handleSave() {
    setMessage("");
    setErrors([]);
    const result = validateSite(config);
    if (!result.ok) {
      setErrors(result.errors.map(friendly));
      return false;
    }
    setSaving(true);
    const { error } = await supabase
      .from("websites")
      .update({ config: result.data, updated_at: new Date().toISOString() })
      .eq("id", website.id);
    setSaving(false);
    if (error) {
      setMessage("Error: " + error.message);
      return false;
    }

    // Delete photo files that are no longer used anywhere on the website.
    const before = collectImageUrls(saved ? JSON.parse(saved) : null);
    const after = collectImageUrls(result.data);
    for (const url of before) {
      if (!after.has(url)) deleteBusinessImage(url);
    }

    setConfig(result.data);
    setSaved(JSON.stringify(result.data));
    setMessage(website.is_published ? "Saved. Your live website is updated." : "Saved.");
    return true;
  }

  // Saves any changes first, so visitors never see an older version than the editor shows.
  async function handlePublish() {
    if (dirty && !(await handleSave())) return;
    setPublishing(true);
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("websites")
      .update({ is_published: true, published_at: now, updated_at: now })
      .eq("id", website.id)
      .select("id, is_published")
      .single();
    setPublishing(false);
    if (error) return setMessage("Error: " + error.message);
    setWebsite(data);
    setMessage("Published! Visitors can now open your website.");
  }

  if (loading) return <p className="p-6">Loading...</p>;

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
          {dirty && <span className="text-xs bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">Unsaved changes</span>}
        </div>
        <div className="flex items-center gap-3">
          {message && (
            <span className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || publishing || !dirty}
            className="min-h-11 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : dirty ? "Save" : "Saved"}
          </button>
          {website.is_published ? (
            <a
              href={"/s/" + business.slug}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-green-100 px-4 py-2 text-sm font-semibold text-green-800 hover:underline"
            >
              <Globe className="h-4 w-4" aria-hidden="true" /> Live <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">(opens your website in a new tab)</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handlePublish}
              disabled={saving || publishing}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50"
            >
              <Globe className="h-4 w-4" aria-hidden="true" /> {publishing ? "Publishing..." : dirty ? "Save and publish" : "Publish"}
            </button>
          )}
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
        <div className={(tab === "edit" ? "block" : "hidden") + " lg:block space-y-5"}>
          {website.is_published && (
            <p className="text-sm bg-blue-100 text-blue-800 rounded-md p-3">
              Your website is published. When you click Save, the live website changes right away. To take it offline, use{" "}
              <Link to="/settings" className="font-semibold underline">Settings</Link>.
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

          <section className="space-y-3">
            <h2 className="font-semibold">Sections</h2>
            {config.sections.map((s, i) => (
              <div key={i} className="bg-white border rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">{i + 1}. {SECTION_LABEL[s.type] || s.type}</p>
                  <div className="flex gap-3 text-sm">
                    <button type="button" disabled={i === 0} onClick={() => moveSection(i, -1)} className="underline disabled:opacity-30">Up</button>
                    <button type="button" disabled={i === config.sections.length - 1} onClick={() => moveSection(i, 1)} className="underline disabled:opacity-30">Down</button>
                    <button type="button" disabled={config.sections.length <= 1} onClick={() => removeSection(i)} className="underline text-red-600 disabled:opacity-30">Remove</button>
                  </div>
                </div>
                <SectionFields s={s} i={i} setSection={setSection} businessId={business.id} hasEnquiry={config.sections.some((x) => x.type === "enquiry")} />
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
            </div>
            <p className="text-xs text-slate-500">
              Your products, menu or programmes are managed on the <Link to="/menu" className="underline">Menu page</Link>. They appear before the contact section.
            </p>
          </section>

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

        <div className={(tab === "preview" ? "block" : "hidden") + " lg:block lg:sticky lg:top-38 lg:self-start space-y-3"}>
          <div className="flex gap-2">
            {[["desktop", "Desktop"], ["mobile", "Mobile"]].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setDevice(key)}
                className={"px-3 py-1 rounded-md text-sm border " + (device === key ? "bg-slate-900 text-white" : "bg-white")}
              >
                {label}
              </button>
            ))}
            <span className="text-xs text-slate-500 self-center">Live preview</span>
          </div>
          <div className="max-h-[75vh] overflow-y-auto border rounded-xl bg-slate-200">
            <div
              className="mx-auto bg-white"
              style={{ maxWidth: device === "mobile" ? "390px" : "100%", transform: "translateZ(0)" }}
            >
              <SiteRenderer site={config} products={products} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}