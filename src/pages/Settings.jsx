import PageHeader from "../components/ui/PageHeader.jsx";
import { PageSkeleton } from "../components/ui/Skeleton.jsx";
import { hasModule } from "../platform/registry.js";
import { typeChoices } from "../templates/industries.js";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { motion } from "motion/react";
import { supabase } from "../lib/supabase.js";
import { buildSiteFromProfile } from "../templates/buildSiteFromProfile.js";
import { studioError } from "../lib/websiteStudio.js";
import { deleteFreedImages } from "../utils/imageUpload.js";
import { Stagger, Item } from "../components/ui/motion.jsx";
import AccountCard from "../components/settings/AccountCard.jsx";
import AppCard from "../components/settings/AppCard.jsx";
import ModulesCard from "../components/settings/ModulesCard.jsx";
import ActivityCard from "../components/settings/ActivityCard.jsx";
import BusinessDetailsCard from "../components/settings/BusinessDetailsCard.jsx";
import PaymentCard from "../components/settings/PaymentCard.jsx";
import TeamCard from "../components/settings/TeamCard.jsx";
import { Card } from "../components/ui/Card.jsx";


const input = "w-full rounded-xl border border-sage-300 bg-cream px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";


export default function Settings() {
  const { business, role, ready, refreshBusiness } = useShell();
  const isAdmin = role === "owner" || role === "admin";
  const [form, setForm] = useState({ name: "", business_type: "other", description: "", location: "", phone: "" });
  const shownProfile = useRef("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(null);
  const [wBusy, setWBusy] = useState(false);
  const [wMessage, setWMessage] = useState("");

  useEffect(() => {
    if (!business) return;
    // Switching a module loads the business again. Only a newer profile may replace what is being typed here.
    const version = business.id + " " + business.updated_at;
    if (shownProfile.current !== version) {
      shownProfile.current = version;
      setForm({
        name: business.name ?? "",
        business_type: business.business_type ?? "other",
        description: business.description ?? "",
        location: business.location ?? "",
        phone: business.phone ?? "",
      });
    }
    supabase
      .from("websites")
      .select("id, is_published")
      .eq("business_id", business.id)
      .maybeSingle()
      .then(({ data }) => setWebsite(data));
  }, [business]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    const { error } = await supabase
      .from("businesses")
      .update({ ...form, updated_at: new Date().toISOString() })
      .eq("id", business.id);
    setSaving(false);
    if (error) return setMessage("Error: " + error.message);
    setMessage("Saved!");
    refreshBusiness();
  }

  async function handleBuildWebsite() {
    const ask = website?.is_published
      ? "This puts a basic website built from your profile in the editor, as a draft. Visitors keep seeing your live website until you publish. Changes you have not published are replaced. Continue?"
      : "This replaces your website with a basic one built from your profile. Your AI or editor changes will be lost. Continue?";
    if (website && !window.confirm(ask)) return;
    setWBusy(true);
    setWMessage("");
    const built = buildSiteFromProfile(business);
    if (!built.ok) {
      setWBusy(false);
      return setWMessage("Error: " + built.errors.join("; "));
    }
    const saved = await supabase.rpc("save_website_draft", { p_business_id: business.id, p_config: built.data });
    const { data, error } = saved.error
      ? saved
      : await supabase.from("websites").select("id, is_published").eq("business_id", business.id).single();
    setWBusy(false);
    if (error) return setWMessage("Error: " + studioError(error, "Could not make the website. Please try again."));
    deleteFreedImages(saved.data?.freed_images);
    setWebsite(data);
    setWMessage(
      data.is_published && saved.data?.has_draft
        ? "A basic website is saved as a draft. Open the editor to check it and publish."
        : "Basic website created from your profile."
    );
  }

  async function handleTogglePublish() {
    setWBusy(true);
    setWMessage("");
    const publish = !website.is_published;
    // Publishing goes through publish_website, which also puts any saved draft live and keeps a copy in the history.
    const result = publish
      ? await supabase.rpc("publish_website", { p_business_id: business.id })
      : await supabase
          .from("websites")
          .update({ is_published: false, published_at: null, updated_at: new Date().toISOString() })
          .eq("id", website.id);
    setWBusy(false);
    if (result.error) return setWMessage("Error: " + studioError(result.error, "Could not change that. Please try again."));
    if (publish) deleteFreedImages(result.data?.freed_images);
    setWebsite({ ...website, is_published: publish });
    setWMessage(publish ? "Published! Visitors can open your website." : "Unpublished. Visitors can no longer see it.");
  }

  if (!ready) return <PageSkeleton />;
  if (!business) {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to overview</Link>
        <AppCard />
      </div>
    );
  }

  return (
    <Stagger className="mx-auto max-w-3xl space-y-6 px-4 py-5 sm:p-6">
      <Item>
        <PageHeader title="Settings" text={isAdmin ? "Your business, website, team and login." : "Your login and your team."} />
      </Item>

      <Item>
        <AccountCard />
      </Item>

      <Item>
        <TeamCard business={business} role={role} onLeft={() => window.location.assign("/dashboard")} />
      </Item>

      {isAdmin && (<>

      {hasModule(business, "commerce.orders") && (
        <Item>
          <PaymentCard key={business.id} business={business} role={role} />
        </Item>
      )}

      <Item>
        <Card>
          <h2 className="font-semibold">Business profile</h2>
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Business name</span>
              <input className={input} placeholder="For example Himalayan Momo House" value={form.name} onChange={(e) => update("name", e.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Business type</span>
              <select className={input} value={form.business_type} onChange={(e) => update("business_type", e.target.value)}>
                {typeChoices(business?.business_type ?? "other").map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">About your business</span>
              <textarea className={input} rows={4} placeholder="Describe your business (what you sell, who you serve)" value={form.description} onChange={(e) => update("description", e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Location</span>
              <input className={input} placeholder="Location (for example Butwal, Rupandehi)" value={form.location} onChange={(e) => update("location", e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Phone</span>
              <input className={input} placeholder="Phone (for example 98XXXXXXXX)" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
            </label>
            {message && (
              <p className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</p>
            )}
            <motion.button whileTap={{ scale: 0.98 }} disabled={saving} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">
              {saving ? "Saving..." : "Save changes"}
            </motion.button>
          </form>
        </Card>
      </Item>

      <Item>
        <ModulesCard key={business.id} business={business} role={role} onChanged={refreshBusiness} published={Boolean(website?.is_published)} />
      </Item>

      <Item>
        <BusinessDetailsCard key={business.id} business={business} />
      </Item>

      <Item>
        <Card>
          <h2 className="font-semibold">Your website</h2>
          <p className="mt-1 text-sm text-slate-600">
            {website
              ? website.is_published ? "Published: visitors can see it." : "Not published: only your team can see it."
              : "You do not have a website yet. Use the AI writer to create one, or build a basic one here."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {website && (
              <motion.button whileTap={{ scale: 0.98 }} onClick={handleTogglePublish} disabled={wBusy}
                className={"rounded-xl px-6 py-2.5 text-sm font-semibold disabled:opacity-50 " + (website.is_published ? "border border-sage-300 hover:bg-sage-100" : "bg-amber-500 text-forest-950 hover:bg-amber-400")}>
                {website.is_published ? "Unpublish" : "Publish website"}
              </motion.button>
            )}
            <Link to="/ai" className="rounded-xl border border-sage-300 px-6 py-2.5 text-sm font-semibold hover:bg-sage-100">Write with AI</Link>
            <button onClick={handleBuildWebsite} disabled={wBusy} className="rounded-xl px-4 py-2.5 text-sm text-slate-600 underline disabled:opacity-50">
              {website ? "Reset to a basic website" : "Create a basic website"}
            </button>
          </div>
          {website?.is_published && (
            <p className="mt-4 text-sm">
              Public address:{" "}
              <a className="underline" href={"/s/" + business.slug} target="_blank" rel="noreferrer">
                {window.location.origin + "/s/" + business.slug}
              </a>
            </p>
          )}
          {wMessage && (
            <p className={"mt-3 text-sm " + (wMessage.startsWith("Error") ? "text-red-600" : "text-green-700")}>{wMessage}</p>
          )}
        </Card>
      </Item>

      <Item>
        <ActivityCard key={business.id} business={business} />
      </Item>
      </>)}

      <Item>
        <AppCard />
      </Item>
    </Stagger>
  );
}