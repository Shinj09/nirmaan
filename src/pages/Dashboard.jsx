import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";

const TYPES = [
  "restaurant", "cafe", "hotel", "travel agency", "retail shop", "ecommerce",
  "clothing brand", "beauty salon", "real estate", "professional services",
  "portfolio", "education", "other",
];

function makeSlug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "business";
  return base + "-" + Math.random().toString(36).slice(2, 6);
}

const EMPTY = { name: "", business_type: "restaurant", description: "", location: "", phone: "" };

export default function Dashboard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [business, setBusiness] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("memberships")
        .select("role, businesses(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (error) {
        setMessage("Error: " + error.message);
      } else if (data.length > 0 && data[0].businesses) {
        const b = data[0].businesses;
        setBusiness(b);
        setForm({
          name: b.name ?? "",
          business_type: b.business_type ?? "other",
          description: b.description ?? "",
          location: b.location ?? "",
          phone: b.phone ?? "",
        });
      }
      setLoading(false);
    }
    load();
  }, [user.id]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    let result;
    if (business) {
      result = await supabase.from("businesses")
        .update({ ...form, updated_at: new Date().toISOString() })
        .eq("id", business.id).select().single();
    } else {
      result = await supabase.from("businesses")
        .insert({ ...form, owner_id: user.id, slug: makeSlug(form.name) })
        .select().single();
    }
    setSaving(false);
    if (result.error) return setMessage("Error: " + result.error.message);
    setBusiness(result.data);
    setMessage("Saved!");
  }

  async function handleLogout() {
    await signOut();
    navigate("/login");
  }

  if (loading) return <p className="p-6">Loading...</p>;

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">NIRMAAN Dashboard</h1>
<div className="flex gap-4 text-sm">
  <Link to="/preview" className="underline">Preview sample website</Link>
  <button onClick={handleLogout} className="underline">Log out</button>
</div>
</header>
        <p className="text-sm text-slate-600">Logged in as {user.email}</p>

        <form onSubmit={handleSave} className="bg-white border rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold">
            {business ? "Your business profile" : "Create your business"}
          </h2>
          <input className="w-full border rounded-md px-3 py-2" placeholder="Business name"
            value={form.name} onChange={(e) => update("name", e.target.value)} required />
          <select className="w-full border rounded-md px-3 py-2"
            value={form.business_type} onChange={(e) => update("business_type", e.target.value)}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <textarea className="w-full border rounded-md px-3 py-2" rows={4}
            placeholder="Describe your business (what you sell, who you serve)"
            value={form.description} onChange={(e) => update("description", e.target.value)} />
          <input className="w-full border rounded-md px-3 py-2" placeholder="Location (e.g. Butwal, Rupandehi)"
            value={form.location} onChange={(e) => update("location", e.target.value)} />
          <input className="w-full border rounded-md px-3 py-2" placeholder="Phone (e.g. 98XXXXXXXX)"
            value={form.phone} onChange={(e) => update("phone", e.target.value)} />
          {message && (
            <p className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</p>
          )}
          <button disabled={saving} className="bg-slate-900 text-white rounded-md px-4 py-2 disabled:opacity-50">
            {saving ? "Saving..." : business ? "Save changes" : "Create business"}
          </button>
          {business && <p className="text-xs text-slate-500">Website address ID: {business.slug}</p>}
        </form>
      </div>
    </main>
  );
}