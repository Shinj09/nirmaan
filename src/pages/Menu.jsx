import { motion } from "motion/react";
import { Camera, Plus } from "lucide-react";
import { ENTER } from "../lib/motion.js";
import { Enter } from "../components/ui/motion.jsx";
import Button from "../components/ui/Button.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { PageSkeleton } from "../components/ui/Skeleton.jsx";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { takePhotos } from "../lib/photoHandoff.js";
import { useShell } from "../contexts/ShellContext.js";
import { supabase } from "../lib/supabase.js";
import { hasModule, industryOf } from "../platform/registry.js";
import { itemWords, withArticle } from "../templates/industries.js";
import { uploadBusinessImage, deleteBusinessImage, validateImageFile } from "../utils/imageUpload.js";
import { optionLine, optionPayload, optionsProblem } from "../lib/clothing.js";
import SizeCharts from "../components/shop/SizeCharts.jsx";
import SizesEditor from "../components/shop/SizesEditor.jsx";
import StockList from "../components/shop/StockList.jsx";
import { BADGES, MAX_PHOTOS, badgeLabel, inStock, onSale, productPhotos, productSaveError, salePercent, soldOutLabel } from "../lib/products.js";

const PhotoImportTab = lazy(() => import("../components/ai/PhotoImportTab.jsx"));

const EMPTY = { name: "", price: "", compareAt: "", brand: "", badge: "", category: "", description: "" };
const inputCls = "w-full border rounded-md px-3 py-2";

function formatPrice(p) {
  return "Rs. " + Number(p).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

// Deletes the photos that nothing uses any more: no other item, not the website, its draft or a kept version.
// The server decides. If it cannot be asked, nothing is deleted: a spare file is better than a missing photo.
async function deleteUnusedPhotos(businessId, urls) {
  const candidates = [...new Set(urls.filter(Boolean))];
  if (candidates.length === 0) return;
  const { data, error } = await supabase.rpc("unused_business_images", { p_business_id: businessId, p_candidates: candidates });
  if (error || !Array.isArray(data)) return;
  await Promise.all(data.map((url) => deleteBusinessImage(url).catch(() => {})));
}

let lastKey = 0;
const savedPhoto = (url) => ({ key: ++lastKey, url, file: null, preview: "" });

function Field({ label, hint = "", children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const GREY = "text-slate-600 hover:text-slate-900";
const small = `inline-flex min-h-9 items-center rounded-full px-3 font-medium ${GREY} hover:bg-sage-100`;

export default function Menu() {
  const { business, role, ready } = useShell();
  const canEdit = role === "owner" || role === "admin";
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  // Reading a menu, price list or product photos: null when closed, otherwise the photos it starts with.
  const [reading, setReading] = useState(/** @type {File[]|null} */ (null));
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("add") !== "photo") return;
    setReading(takePhotos());
    setParams({}, { replace: true });
  }, [params, setParams]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // The item's photos in order, the main one first. Saved photos have a url; new ones a file and a preview.
  const [photos, setPhotos] = useState(/** @type {{key: number, url: string, file: File | null, preview: string}[]} */ ([]));
  const previews = useRef(new Set());
  // Sizes and colours of the item in the form, and the shop's size charts.
  const [options, setOptions] = useState(/** @type {ReturnType<typeof optionLine>[]} */ ([]));
  const [chartId, setChartId] = useState("");
  const [charts, setCharts] = useState([]);
  const sizes = hasModule(business, "commerce.sizes");

  async function loadProducts(businessId) {
    if (sizes) supabase.from("size_charts").select("id, name, rows").eq("business_id", businessId).order("created_at").then(({ data }) => setCharts(data ?? []));
    const { data, error } = await supabase
      .from("products")
      .select("*, product_variants(id, size, colour, stock, sort_order)")
      .eq("business_id", businessId)
      .order("sort_order")
      .order("created_at");
    if (error) setMessage("Error: " + error.message);
    else setProducts(data);
  }

  // Load the list, and show the assistant's changes at once when it adds or changes items while this page is open.
  useEffect(() => {
    if (!business) return;
    loadProducts(business.id).then(() => setLoading(false));
    const refresh = () => loadProducts(business.id);
    window.addEventListener("nirmaan:items-changed", refresh);
    return () => window.removeEventListener("nirmaan:items-changed", refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  useEffect(() => {
    const open = previews.current;
    return () => open.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function dropPreview(photo) {
    if (!photo.preview) return;
    URL.revokeObjectURL(photo.preview);
    previews.current.delete(photo.preview);
  }

  // Empties the parts of the form that are not text: photos, sizes and the chart.
  function clearPhotos() {
    photos.forEach(dropPreview);
    setPhotos([]);
    setOptions([]);
    setChartId("");
  }

  function handleFiles(e) {
    const chosen = Array.from(e.target.files || []);
    e.target.value = "";
    if (chosen.length === 0) return;
    setMessage("");
    const next = [];
    for (const f of chosen) {
      const problem = validateImageFile(f);
      if (problem) {
        setMessage("Error: " + problem);
        continue;
      }
      if (photos.length + next.length >= MAX_PHOTOS) {
        setMessage("Error: an item can have up to " + MAX_PHOTOS + " photos.");
        break;
      }
      const preview = URL.createObjectURL(f);
      previews.current.add(preview);
      next.push({ key: ++lastKey, url: "", file: f, preview });
    }
    if (next.length) setPhotos((ps) => [...ps, ...next]);
  }

  function removePhoto(photo) {
    dropPreview(photo);
    setPhotos((ps) => ps.filter((x) => x.key !== photo.key));
  }

  function makeMain(photo) {
    setPhotos((ps) => [photo, ...ps.filter((x) => x.key !== photo.key)]);
  }

  function startEdit(p) {
    clearPhotos();
    setEditingId(p.id);
    setForm({
      name: p.name,
      price: String(p.price),
      compareAt: p.compare_at_price === null || p.compare_at_price === undefined ? "" : String(p.compare_at_price),
      brand: p.brand || "",
      badge: p.badge || "",
      category: p.category || "",
      description: p.description || "",
    });
    setPhotos(productPhotos(p).map(savedPhoto));
    setOptions([...(p.product_variants ?? [])].sort((a, b) => a.sort_order - b.sort_order).map(optionLine));
    setChartId(p.size_chart_id ?? "");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setAdding(false);
    setEditingId(null);
    setForm(EMPTY);
    clearPhotos();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    const price = Number(form.price);
    if (form.price.trim() === "" || !Number.isFinite(price) || price < 0) {
      return setMessage("Error: price must be a number like 180");
    }
    let compareAt = null;
    if (form.compareAt.trim() !== "") {
      compareAt = Number(form.compareAt);
      if (!Number.isFinite(compareAt) || compareAt <= price) {
        return setMessage("Error: the was-price must be higher than the price, or leave it empty.");
      }
    }
    const problem = optionsProblem(options);
    if (problem) return setMessage("Error: " + problem);
    setBusy(true);

    // 1) Upload the new photos in order. If one fails, the ones already uploaded are deleted again.
    const uploaded = [];
    const urls = [];
    try {
      for (const ph of photos) {
        if (ph.url) urls.push(ph.url);
        else if (ph.file) {
          const { url } = await uploadBusinessImage(business.id, ph.file, 1000);
          uploaded.push(url);
          urls.push(url);
        }
      }
    } catch (err) {
      uploaded.forEach((u) => deleteBusinessImage(u).catch(() => {}));
      setBusy(false);
      return setMessage("Error: " + (err?.message || "a photo could not be uploaded."));
    }

    const payload = {
      name: form.name.trim(),
      price,
      compare_at_price: compareAt,
      brand: form.brand.trim(),
      badge: form.badge,
      category: form.category.trim(),
      description: form.description.trim(),
      image_url: urls[0] ?? null,
      gallery: urls.slice(1),
      ...(sizes ? { size_chart_id: options.length ? chartId || null : null } : {}),
    };
    const before = editingId ? productPhotos(products.find((p) => p.id === editingId)) : [];

    let result;
    if (editingId) {
      result = await supabase
        .from("products")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", editingId)
        .select("id")
        .single();
    } else {
      const nextOrder = products.length ? Math.max(...products.map((p) => p.sort_order)) + 1 : 0;
      result = await supabase
        .from("products")
        // Hidden until its sizes are saved, so nobody can order it without choosing one.
        .insert({ ...payload, business_id: business.id, sort_order: nextOrder, is_available: options.length === 0 })
        .select("id")
        .single();
    }

    if (result.error) {
      setBusy(false);
      uploaded.forEach((u) => deleteBusinessImage(u).catch(() => {})); // the save did not happen, so nothing uses them
      return setMessage("Error: " + productSaveError(result.error));
    }
    // 2) Photos this item no longer has are deleted once nothing else uses them.
    deleteUnusedPhotos(business.id, before.filter((u) => !urls.includes(u)));

    // 3) Sizes, colours and pieces. The database adds or takes only what changed here, so new orders still count.
    const hadOptions = Boolean(products.find((p) => p.id === editingId)?.product_variants?.length);
    if (options.length || hadOptions) {
      let { error } = await supabase.rpc("save_variants", { p_product: result.data.id, p_items: optionPayload(options) });
      if (!error && !editingId) ({ error } = await supabase.from("products").update({ is_available: true }).eq("id", result.data.id));
      if (error) {
        setBusy(false);
        cancelEdit();
        await loadProducts(business.id);
        return setMessage("Error: the item was saved" + (editingId ? "" : ", hidden from the website") + ", but its sizes were not. Open it with Edit and try again. " + (error.code === "22023" ? error.message : ""));
      }
    }
    setBusy(false);

    setMessage(editingId ? "Item updated." : "Item added.");
    setAdding(!editingId); // several new ones in a row are common
    setEditingId(null);
    setForm(EMPTY);
    clearPhotos();
    await loadProducts(business.id);
  }

  async function setFlags(p, changes) {
    const { error } = await supabase
      .from("products")
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq("id", p.id);
    if (error) return setMessage("Error: " + productSaveError(error));
    await loadProducts(business.id);
  }

  async function remove(p) {
    if (!window.confirm('Delete "' + p.name + '"? This cannot be undone.')) return;
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) return setMessage("Error: " + error.message);
    deleteUnusedPhotos(business.id, productPhotos(p));
    if (editingId === p.id) cancelEdit();
    await loadProducts(business.id);
  }

  if (!ready || (business && loading)) return <PageSkeleton />;

  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const words = itemWords(business.business_type);
  // The list comes first. The form opens when it is asked for, and by itself while the list is empty.
  const formOpen = canEdit && (adding || editingId !== null || (products.length === 0 && !reading));
  const soldOut = soldOutLabel(industryOf(business).site);
  const priceNow = Number(form.price);
  const wasNow = Number(form.compareAt);
  const preview = form.compareAt.trim() !== "" && onSale(priceNow, wasNow) ? salePercent(priceNow, wasNow) : null;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-5 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <PageHeader title={words.heading}
          text={<>They show on your website once it is published. &ldquo;{soldOut}&rdquo; ones stay there in grey, hidden ones do not.</>}>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              {!reading && <Button variant="secondary" onClick={() => { setMessage(""); setReading([]); }}><Camera className="h-4 w-4" aria-hidden="true" /> From a photo</Button>}
              {!formOpen && <Button onClick={() => { setMessage(""); setAdding(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Add {words.noun}</Button>}
            </div>
          )}
        </PageHeader>

        {!canEdit && (
          <p className="rounded-lg border bg-white p-4 text-sm text-slate-700">Only the owner and admins can add or change items.</p>
        )}

        {canEdit && reading && (
          <section aria-label="Add from a photo" className="space-y-2">
            <Suspense fallback={<p className="text-sm text-slate-600">Opening...</p>}>
              <PhotoImportTab business={business} start={reading} onAdded={(n) => {
                setReading(null);
                setMessage(n === 1 ? "1 item added. Change it below like any other." : n + " items added. Each one is its own item below, with its own buttons.");
                loadProducts(business.id);
              }} />
            </Suspense>
            <Button variant="ghost" onClick={() => setReading(null)}>Close</Button>
          </section>
        )}

        {formOpen && (
          <motion.form onSubmit={handleSubmit} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={ENTER}
            className="space-y-4 rounded-2xl border border-sage-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold">{editingId ? "Edit " + words.noun : "Add " + withArticle(words.noun)}</h2>
            <Field label="Name">
              <input className={inputCls} placeholder={"Name (e.g. " + words.name + ")"}
                value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={100} required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Price in Rs.">
                <input className={inputCls} type="number" min="0" step="any"
                  placeholder={"e.g. " + words.price.replace(/[^\d,]/g, "")}
                  value={form.price} onChange={(e) => update("price", e.target.value)} required />
              </Field>
              <Field label="Was-price in Rs. (optional)"
                hint={preview === null ? "Shown crossed out. Customers pay the price." : preview >= 1 ? "Shows as " + preview + "% off." : "Shows as Sale."}>
                <input className={inputCls} type="number" min="0" step="any" placeholder="Leave empty if not on sale"
                  value={form.compareAt} onChange={(e) => update("compareAt", e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand (optional)">
                <input className={inputCls} placeholder="e.g. Himalayan Java" value={form.brand}
                  onChange={(e) => update("brand", e.target.value)} maxLength={60} />
              </Field>
              <Field label="Badge (optional)">
                <select className={inputCls + " bg-white"} value={form.badge} onChange={(e) => update("badge", e.target.value)}>
                  {BADGES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Category">
              <input className={inputCls} list="category-list"
                placeholder={"Category (e.g. " + words.category + ")"}
                value={form.category} onChange={(e) => update("category", e.target.value)} maxLength={60} />
            </Field>
            <datalist id="category-list">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
            <Field label="Description (optional)">
              <textarea className={inputCls} rows={2}
                placeholder={words.description}
                value={form.description} onChange={(e) => update("description", e.target.value)} maxLength={300} />
            </Field>

            {(sizes || options.length > 0) && <SizesEditor key={editingId ?? "new"} lines={options} onChange={setOptions} charts={charts} chartId={chartId} onChart={setChartId} />}

            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Photos (optional, up to {MAX_PHOTOS})</p>
              {photos.length > 0 && (
                <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {photos.map((ph, i) => (
                    <li key={ph.key} className="space-y-1">
                      <div className="relative">
                        <img src={ph.preview || ph.url} alt={"Photo " + (i + 1)} className="aspect-square w-full rounded-lg object-cover border" />
                        {i === 0 && <span className="absolute left-1 top-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[11px] font-semibold text-white">Main</span>}
                      </div>
                      <div className="flex flex-col items-start text-xs">
                        {i > 0 && <button type="button" onClick={() => makeMain(ph)} className="min-h-6 underline">Make main</button>}
                        <button type="button" onClick={() => removePhoto(ph)} className="min-h-6 underline text-red-600">Remove</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {photos.length < MAX_PHOTOS && (
                <input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Add photos"
                  onChange={handleFiles} className="block w-full text-sm text-slate-600 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-slate-300 file:bg-sage-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-900 hover:file:bg-sage-200" />
              )}
              <p className="text-xs text-slate-500">JPG, PNG or WebP. The first photo is the main one. Photos are resized automatically.</p>
            </div>

            {message && (
              <p className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</p>
            )}
            <div className="flex gap-3">
              <Button type="submit" loading={busy}>
                {busy ? "Saving..." : editingId ? "Save changes" : "Add " + words.noun}
              </Button>
              {(editingId || products.length > 0) && (
                <Button variant="secondary" onClick={cancelEdit}>{editingId ? "Cancel" : "Close"}</Button>
              )}
            </div>
          </motion.form>
        )}
        {!formOpen && message && <p role="status" className={"text-sm " + (message.startsWith("Error") ? "text-red-600" : "text-green-700")}>{message}</p>}

        <section className="space-y-3">
          <h2 className="font-semibold">Your list ({products.length})</h2>
          {products.length === 0 && <p className="text-sm text-slate-600">No items yet.{canEdit ? " Add your first one above." : ""}</p>}
          {products.map((p, i) => {
            const photoCount = productPhotos(p).length;
            const pct = salePercent(p.price, p.compare_at_price);
            return (
              <Enter i={i} key={p.id} className="rounded-2xl border border-sage-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className={"flex gap-3 " + (p.is_available && inStock(p) ? "" : "opacity-60")}>
                  {p.image_url && (
                    <img src={p.image_url} alt="" className="h-16 w-16 rounded-xl object-cover shrink-0" />
                  )}
                  <div>
                    <p className="font-medium">
                      {p.name} <span className="text-slate-600">&middot; {formatPrice(p.price)}</span>
                      {onSale(p.price, p.compare_at_price) && (
                        <span className="ml-1 text-sm text-slate-500 line-through">{formatPrice(p.compare_at_price)}</span>
                      )}
                    </p>
                    {(p.brand || p.category) && (
                      <p className="text-xs text-slate-500">{[p.brand, p.category].filter(Boolean).join(" · ")}</p>
                    )}
                    {p.description && <p className="text-sm text-slate-600 mt-1">{p.description}</p>}
                    <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                      {p.badge && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{badgeLabel(p.badge)}</span>}
                      {onSale(p.price, p.compare_at_price) && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">{pct >= 1 ? pct + "% off" : "Sale"}</span>
                      )}
                      {photoCount > 1 && <span className="text-slate-500">{photoCount} photos</span>}
                      {!inStock(p) && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">{soldOut}</span>}
                      {!p.is_available && <span className="font-medium text-red-600">Hidden from website</span>}
                    </div>
                  </div>
                </div>
              </div>
              {canEdit && (
                <div className="-mx-2 mt-3 flex flex-wrap border-t border-sage-200 pt-2 text-sm">
                  <button onClick={() => startEdit(p)} className={small}>Edit</button>
                  {/* With no pieces left, only a new count can bring it back. */}
                  {(p.in_stock === false || inStock(p)) && (
                    <button onClick={() => setFlags(p, { in_stock: p.in_stock === false })} className={small}>
                      {p.in_stock === false ? "Available again" : "Mark as " + soldOut.toLowerCase()}
                    </button>
                  )}
                  <button onClick={() => setFlags(p, { is_available: !p.is_available })} className={small}>
                    {p.is_available ? "Hide" : "Show"}
                  </button>
                  <button onClick={() => remove(p)} className={small.replace(GREY, "text-red-600")}>Delete</button>
                </div>
              )}
              {p.product_variants?.length > 0 && <StockList variants={p.product_variants} onChanged={() => loadProducts(business.id)} />}
              </Enter>
            );
          })}
        </section>

        {sizes && canEdit && <SizeCharts businessId={business.id} charts={charts} onChanged={() => loadProducts(business.id)} />}
      </div>
    </main>
  );
}
