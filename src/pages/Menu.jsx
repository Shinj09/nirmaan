import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";

const EMPTY = { name: "", price: "", category: "", description: "" };

function formatPrice(p) {
  return "Rs. " + Number(p).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export default function Menu() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function loadProducts(businessId) {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("business_id", businessId)
      .order("sort_order")
      .order("created_at");
    if (error) setMessage("Error: " + error.message);
    else setProducts(data);
  }

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("memberships")
        .select("businesses(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (error) {
        setMessage("Error: " + error.message);
      } else if (data.length > 0 && data[0].businesses) {
        setBusiness(data[0].businesses);
        await loadProducts(data[0].businesses.id);
      }
      setLoading(false);
    }
    load();
  }, [user.id]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function startEdit(p) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      price: String(p.price),
      category: p.category || "",
      description: p.description || "",
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      return setMessage("Error: price must be a number like 180");
    }
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      price,
      category: form.category.trim(),
      description: form.description.trim(),
    };
    let result;
    if (editingId) {
      result = await supabase
        .from("products")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", editingId);
    } else {
      const nextOrder = products.length ? Math.max(...products.map((p) => p.sort_order)) + 1 : 0;
      result = await supabase
        .from("products")
        .insert({ ...payload, business_id: business.id, sort_order: nextOrder });
    }
    setBusy(false);
    if (result.error) return setMessage("Error: " + result.error.message);
    setMessage(editingId ? "Item updated." : "Item added.");
    setEditingId(null);
    setForm(EMPTY);
    await loadProducts(business.id);
  }

  async function toggleAvailable(p) {
    const { error } = await supabase
      .from("products")
      .update({ is_available: !p.is_available, updated_at: new Date().toISOString() })
      .eq("id", p.id);
    if (error) return setMessage("Error: " + error.message);
    await loadProducts(business.id);
  }

  async function remove(p) {
    if (!window.confirm('Delete "' + p.name + '"? This cannot be undone.')) return;
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) return setMessage("Error: " + error.message);
    if (editingId === p.id) cancelEdit();
    await loadProducts(business.id);
  }

  if (loading) return <p className="p-6">Loading...</p>;

  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Menu</h1>
          <Link to="/dashboard" className="text-sm underline">&larr; Back to dashboard</Link>
        </header>
        <p className="text-sm text-slate-600">
          Items appear on your public website once it is published. Business: {business.name}
        </p>

        <form onSubmit={handleSubmit} className="bg-white border rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold">{editingId ? "Edit item" : "Add an item"}</h2>
          <input className="w-full border rounded-md px-3 py-2" placeholder="Item name (e.g. Chicken Momo)"
            value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={100} required />
          <input className="w-full border rounded-md px-3 py-2" type="number" min="0" step="any"
            placeholder="Price in Rs. (e.g. 180)"
            value={form.price} onChange={(e) => update("price", e.target.value)} required />
          <input className="w-full border rounded-md px-3 py-2" list="category-list"
            placeholder="Category (e.g. Snacks, Drinks)"
            value={form.category} onChange={(e) => update("category", e.target.value)} maxLength={60} />
          <datalist id="category-list">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
          <textarea className="w-full border rounded-md px-3 py-2" rows={2}
            placeholder="Short description (optional)"
            value={form.description} onChange={(e) => update("description", e.target.value)} maxLength={300} />
          {message && (
            <p className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</p>
          )}
          <div className="flex gap-3">
            <button disabled={busy} className="bg-slate-900 text-white rounded-md px-4 py-2 disabled:opacity-50">
              {busy ? "Saving..." : editingId ? "Save changes" : "Add item"}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="border rounded-md px-4 py-2">Cancel</button>
            )}
          </div>
        </form>

        <section className="bg-white border rounded-xl p-6 space-y-3">
          <h2 className="text-lg font-semibold">Your items ({products.length})</h2>
          {products.length === 0 && <p className="text-sm text-slate-600">No items yet. Add your first one above.</p>}
          {products.map((p) => (
            <div key={p.id} className="border rounded-lg p-3 flex items-start justify-between gap-3">
              <div className={p.is_available ? "" : "opacity-50"}>
                <p className="font-medium">{p.name} <span className="text-slate-600">&middot; {formatPrice(p.price)}</span></p>
                {p.category && <p className="text-xs text-slate-500">{p.category}</p>}
                {p.description && <p className="text-sm text-slate-600 mt-1">{p.description}</p>}
                {!p.is_available && <p className="text-xs text-red-600 mt-1">Hidden from website</p>}
              </div>
              <div className="flex flex-col gap-1 text-sm items-end">
                <button onClick={() => startEdit(p)} className="underline">Edit</button>
                <button onClick={() => toggleAvailable(p)} className="underline">
                  {p.is_available ? "Hide" : "Show"}
                </button>
                <button onClick={() => remove(p)} className="underline text-red-600">Delete</button>
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}