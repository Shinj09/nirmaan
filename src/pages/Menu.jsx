import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { itemWords } from "../templates/industries.js";
import { uploadBusinessImage, deleteBusinessImage, validateImageFile } from "../utils/imageUpload.js";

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

  // Photo state
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState("");
  const [currentImage, setCurrentImage] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [fileKey, setFileKey] = useState(0);

  useEffect(() => {
    if (!file) {
      setFilePreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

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

  // The assistant can add or change items while this page is open: show its changes at once.
  useEffect(() => {
    if (!business) return;
    const refresh = () => loadProducts(business.id);
    window.addEventListener("nirmaan:items-changed", refresh);
    return () => window.removeEventListener("nirmaan:items-changed", refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function resetImageState() {
    setFile(null);
    setCurrentImage("");
    setRemoveImage(false);
    setFileKey((k) => k + 1);
  }

  function handleFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const problem = validateImageFile(f);
    if (problem) {
      e.target.value = "";
      return setMessage("Error: " + problem);
    }
    setMessage("");
    setFile(f);
    setRemoveImage(false);
  }

  function startEdit(p) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      price: String(p.price),
      category: p.category || "",
      description: p.description || "",
    });
    setFile(null);
    setCurrentImage(p.image_url || "");
    setRemoveImage(false);
    setFileKey((k) => k + 1);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY);
    resetImageState();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      return setMessage("Error: price must be a number like 180");
    }
    setBusy(true);

    // undefined = leave the photo alone, null = remove it, text = new photo
    let imageUrl;
    if (file) {
      try {
        imageUrl = (await uploadBusinessImage(business.id, file, 1000)).url;
      } catch (err) {
        setBusy(false);
        return setMessage("Error: " + err.message);
      }
    } else if (removeImage) {
      imageUrl = null;
    }

    const payload = {
      name: form.name.trim(),
      price,
      category: form.category.trim(),
      description: form.description.trim(),
    };
    if (imageUrl !== undefined) payload.image_url = imageUrl;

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

    if (result.error) {
      if (file && imageUrl) deleteBusinessImage(imageUrl); // do not leave an unused file behind
      return setMessage("Error: " + result.error.message);
    }
    if ((file || removeImage) && currentImage) deleteBusinessImage(currentImage); // remove the replaced photo

    setMessage(editingId ? "Item updated." : "Item added.");
    setEditingId(null);
    setForm(EMPTY);
    resetImageState();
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
    if (p.image_url) deleteBusinessImage(p.image_url);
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
  const shownImage = filePreview || (removeImage ? "" : currentImage);
  const words = itemWords(business.business_type);

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{words.heading}</h1>
          <Link to="/dashboard" className="text-sm underline">&larr; Back to dashboard</Link>
        </header>
        <p className="text-sm text-slate-600">
          Items appear on your public website once it is published. Business: {business.name}
        </p>

        <form onSubmit={handleSubmit} className="bg-white border rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold">{editingId ? "Edit " + words.noun : "Add a " + words.noun}</h2>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Name</span>
            <input className="w-full border rounded-md px-3 py-2" placeholder={"Name (e.g. " + words.name + ")"}
            value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={100} required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Price in Rs.</span>
            <input className="w-full border rounded-md px-3 py-2" type="number" min="0" step="any"
            placeholder={"Price in Rs. (e.g. " + words.price.replace(/[^\d,]/g, "") + ")"}
            value={form.price} onChange={(e) => update("price", e.target.value)} required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Category</span>
            <input className="w-full border rounded-md px-3 py-2" list="category-list"
            placeholder={"Category (e.g. " + words.category + ")"}
            value={form.category} onChange={(e) => update("category", e.target.value)} maxLength={60} />
          </label>
          <datalist id="category-list">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Description (optional)</span>
            <textarea className="w-full border rounded-md px-3 py-2" rows={2}
            placeholder={words.description}
            value={form.description} onChange={(e) => update("description", e.target.value)} maxLength={300} />
          </label>

          <div className="space-y-2">
            <p className="text-sm font-medium">Photo (optional)</p>
            {shownImage && (
              <div className="flex items-center gap-3">
                <img src={shownImage} alt="" className="w-20 h-20 rounded-lg object-cover border" />
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setRemoveImage(true);
                    setFileKey((k) => k + 1);
                  }}
                  className="text-sm underline text-red-600"
                >
                  Remove photo
                </button>
              </div>
            )}
            <input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp"
              onChange={handleFile} className="block w-full text-sm text-slate-600 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-slate-300 file:bg-sage-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-900 hover:file:bg-sage-200" />
            <p className="text-xs text-slate-500">JPG, PNG or WebP. Photos are resized automatically.</p>
          </div>

          {message && (
            <p className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</p>
          )}
          <div className="flex gap-3">
            <button disabled={busy} className="bg-slate-900 text-white rounded-md px-4 py-2 disabled:opacity-50">
              {busy ? "Saving..." : editingId ? "Save changes" : "Add " + words.noun}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="border rounded-md px-4 py-2">Cancel</button>
            )}
          </div>
        </form>

        <section className="bg-white border rounded-xl p-6 space-y-3">
          <h2 className="text-lg font-semibold">Your list ({products.length})</h2>
          {products.length === 0 && <p className="text-sm text-slate-600">No items yet. Add your first one above.</p>}
          {products.map((p) => (
            <div key={p.id} className="border rounded-lg p-3 flex items-start justify-between gap-3">
              <div className={"flex gap-3 " + (p.is_available ? "" : "opacity-50")}>
                {p.image_url && (
                  <img src={p.image_url} alt="" className="w-14 h-14 rounded-md object-cover shrink-0" />
                )}
                <div>
                  <p className="font-medium">{p.name} <span className="text-slate-600">&middot; {formatPrice(p.price)}</span></p>
                  {p.category && <p className="text-xs text-slate-500">{p.category}</p>}
                  {p.description && <p className="text-sm text-slate-600 mt-1">{p.description}</p>}
                  {!p.is_available && <p className="text-xs text-red-600 mt-1">Hidden from website</p>}
                </div>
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