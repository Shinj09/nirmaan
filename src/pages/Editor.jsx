import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { validateSite } from "../templates/schema.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";
import LogoUploader from "../components/editor/LogoUploader.jsx";
import { deleteBusinessImage } from "../utils/imageUpload.js";

const SECTION_LABEL = {
  hero: "Top banner",
  about: "Text section",
  itemList: "Item list",
  contact: "Contact section",
};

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

export default function Editor() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [website, setWebsite] = useState(null);
  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState("");
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
          setConfig(siteRes.data.config);
          setSaved(JSON.stringify(siteRes.data.config));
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
  function addTextSection() {
    setConfig((c) => {
      if (c.sections.length >= 20) return c;
      const section = { type: "about", heading: "New section", body: "Write something here." };
      // Insert before the contact section if there is one.
      const at = c.sections.findIndex((s) => s.type === "contact");
      const next = [...c.sections];
      next.splice(at === -1 ? next.length : at, 0, section);
      return { ...c, sections: next };
    });
  }

  async function handleSave() {
    setMessage("");
    setErrors([]);
    const result = validateSite(config);
    if (!result.ok) {
      setErrors(result.errors.map(friendly));
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("websites")
      .update({ config: result.data, updated_at: new Date().toISOString() })
      .eq("id", website.id);
    setSaving(false);
    if (error) return setMessage("Error: " + error.message);

    // Remove the old logo file from storage if it was replaced or removed.
    const oldLogo = saved ? JSON.parse(saved).brand?.logoUrl || "" : "";
    if (oldLogo && oldLogo !== (result.data.brand.logoUrl || "")) deleteBusinessImage(oldLogo);

    setConfig(result.data);
    setSaved(JSON.stringify(result.data));
    setMessage(website.is_published ? "Saved. Your live website is updated." : "Saved.");
  }

  function renderSectionFields(s, i) {
    if (s.type === "hero") {
      return (
        <>
          <Field label="Heading">
            <input className={inputCls} maxLength={120} value={s.heading} onChange={(e) => setSection(i, "heading", e.target.value)} />
          </Field>
          <Field label="Sub heading">
            <textarea className={inputCls} rows={2} maxLength={300} value={s.subheading} onChange={(e) => setSection(i, "subheading", e.target.value)} />
          </Field>
          <Field label="Button text (leave empty for no button)">
            <input className={inputCls} maxLength={40} value={s.buttonText} onChange={(e) => setSection(i, "buttonText", e.target.value)} />
          </Field>
          <Field
            label="Button link"
            hint="Use #contact to jump to contact, https://wa.me/977XXXXXXXXXX for WhatsApp, or tel:98XXXXXXXX to call."
          >
            <input className={inputCls} value={s.buttonLink} onChange={(e) => setSection(i, "buttonLink", e.target.value)} />
          </Field>
        </>
      );
    }
    if (s.type === "about") {
      return (
        <>
          <Field label="Heading">
            <input className={inputCls} maxLength={120} value={s.heading} onChange={(e) => setSection(i, "heading", e.target.value)} />
          </Field>
          <Field label="Text">
            <textarea className={inputCls} rows={5} maxLength={2000} value={s.body} onChange={(e) => setSection(i, "body", e.target.value)} />
          </Field>
        </>
      );
    }
    if (s.type === "contact") {
      return (
        <>
          <Field label="Heading">
            <input className={inputCls} maxLength={120} value={s.heading} onChange={(e) => setSection(i, "heading", e.target.value)} />
          </Field>
          <Field label="Note (for example opening hours)">
            <textarea className={inputCls} rows={2} maxLength={300} value={s.note} onChange={(e) => setSection(i, "note", e.target.value)} />
          </Field>
        </>
      );
    }
    if (s.type === "itemList") {
      return (
        <Field label="Heading">
          <input className={inputCls} maxLength={120} value={s.heading} onChange={(e) => setSection(i, "heading", e.target.value)} />
        </Field>
      );
    }
    return null;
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
      <header className="sticky top-0 z-20 bg-white border-b px-4 py-3 flex flex-wrap items-center justify-between gap-3">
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
            onClick={handleSave}
            disabled={saving || !dirty}
            className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save"}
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
        <div className={(tab === "edit" ? "block" : "hidden") + " lg:block space-y-5"}>
          {website.is_published && (
            <p className="text-sm bg-blue-50 border border-blue-200 rounded-md p-3">
              Your website is published. When you click Save, the live website changes right away.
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
            <h2 className="font-semibold">Colours and style</h2>
            <div className="flex gap-6">
              <Field label="Main colour">
                <input type="color" className="h-10 w-16 border rounded-md" value={config.theme.primaryColor} onChange={(e) => setGroup("theme", "primaryColor", e.target.value)} />
              </Field>
              <Field label="Button colour">
                <input type="color" className="h-10 w-16 border rounded-md" value={config.theme.accentColor} onChange={(e) => setGroup("theme", "accentColor", e.target.value)} />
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
                {renderSectionFields(s, i)}
              </div>
            ))}
            <button type="button" onClick={addTextSection} className="border rounded-md px-4 py-2 text-sm bg-white">
              + Add text section
            </button>
            <p className="text-xs text-slate-500">
              Your menu items are managed on the <Link to="/menu" className="underline">Menu page</Link>. They appear before the contact section.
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

        <div className={(tab === "preview" ? "block" : "hidden") + " lg:block lg:sticky lg:top-20 lg:self-start space-y-3"}>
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