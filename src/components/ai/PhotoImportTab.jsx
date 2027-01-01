import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Check, ImagePlus, X } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { callBuilder } from "../../lib/aiBuilderApi.js";
import { prepareImageForAi, uploadBusinessImage, deleteBusinessImage, validateImageFile } from "../../utils/imageUpload.js";

const MAX_PHOTOS = 6;
const MAX_READ = 60; // the server reads at most this many items at a time
const NO_FILES = /** @type {File[]} */ ([]);
const priceOk = (p) => p !== "" && Number.isFinite(Number(p)) && Number(p) >= 0;
const cell = "rounded-lg border border-sage-300 bg-cream px-2 py-1.5 text-sm outline-none focus:border-forest-700";

// Owner picks photos of products (or of a printed price list). The AI reads them, the owner
// checks every row, and only then are products added. A product photo becomes its picture.
export default function PhotoImportTab({ business, onAdded, start = NO_FILES }) {
  const [files, setFiles] = useState([]); // [{ id, file, preview }]
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [names, setNames] = useState(new Set());
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState(0);
  const filesRef = useRef(files);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.preview)), []);

  useEffect(() => {
    supabase
      .from("products")
      .select("name")
      .eq("business_id", business.id)
      .then(({ data }) => setNames(new Set((data || []).map((p) => p.name.trim().toLowerCase()))));
  }, [business.id, done]);

  function pick(e) {
    const chosen = Array.from(e.target.files || []);
    e.target.value = "";
    add(chosen);
  }
  // A photo that the assistant passed on is put in place, ready to be read.
  const started = useRef(NO_FILES);
  useEffect(() => {
    if (start.length && started.current !== start) add(start);
    started.current = start;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  function add(/** @type {File[]} */ chosen) {
    setError("");
    const room = MAX_PHOTOS - files.length;
    if (chosen.length > room) setError("You can add up to " + MAX_PHOTOS + " photos at a time.");
    const next = [];
    for (const file of chosen.slice(0, Math.max(0, room))) {
      const problem = validateImageFile(file);
      if (problem) {
        setError(problem);
        continue;
      }
      next.push({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file) });
    }
    setFiles((f) => [...f, ...next]);
    setRows([]); // rows refer to photo positions, so a new reading is needed
  }

  function removePhoto(id) {
    setFiles((fs) => {
      const gone = fs.find((f) => f.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return fs.filter((f) => f.id !== id);
    });
    setRows([]);
  }

  async function readPhotos() {
    setBusy(true);
    setError("");
    setDone(0);
    setRows([]);
    let images;
    try {
      images = await Promise.all(files.map(async (f) => {
        // The small print of a menu needs a sharper photo. With many photos, smaller ones keep it quick.
        const sharp = files.length <= 2 ? await prepareImageForAi(f.file, 1600) : null;
        return sharp && sharp.data.length <= 900_000 ? sharp : prepareImageForAi(f.file);
      }));
    } catch (e) {
      setBusy(false);
      return setError(e.message);
    }
    const res = await callBuilder({ business_id: business.id, mode: "photos", images });
    setBusy(false);
    if (res.error) return setError(res.error);
    const items = res.data.items || [];
    if (items.length === 0) return setError("I could not find any products in those photos. Try a closer, clearer photo.");
    setRows(
      items.map((it) => {
        const duplicate = names.has(it.name.trim().toLowerCase());
        return {
          name: it.name,
          price: it.price === null || it.price === undefined ? "" : String(it.price),
          category: it.category || "",
          description: it.description || "",
          photo: it.photo,
          kind: it.kind,
          attach: it.kind === "product",
          include: !duplicate,
          duplicate,
        };
      })
    );
  }

  function update(i, field, value) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  const chosen = rows.filter((r) => r.include);
  const problems = chosen.filter((r) => !r.name.trim() || !priceOk(r.price)).length;

  async function addItems() {
    setAdding(true);
    setError("");
    const uploaded = [];
    try {
      // 1) Upload each product photo once (two shades of one product share one picture).
      const urlByPhoto = new Map();
      for (const r of chosen) {
        if (r.attach && r.kind === "product" && r.photo && !urlByPhoto.has(r.photo)) {
          const { url } = await uploadBusinessImage(business.id, files[r.photo - 1].file);
          urlByPhoto.set(r.photo, url);
          uploaded.push(url);
        }
      }
      // 2) Add the products after the existing ones.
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
        image_url: r.attach && r.kind === "product" && r.photo ? urlByPhoto.get(r.photo) : null,
      }));
      const { error: insertError } = await supabase.from("products").insert(payload);
      if (insertError) throw new Error(insertError.message);
      files.forEach((f) => URL.revokeObjectURL(f.preview));
      setFiles([]);
      setRows([]);
      setDone(payload.length);
      onAdded?.(payload.length);
    } catch (e) {
      uploaded.forEach((u) => deleteBusinessImage(u)); // do not leave unused photos behind
      setError("Error: " + e.message);
    }
    setAdding(false);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-3 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 font-semibold"><Camera className="h-4 w-4 text-amber-600" /> Turn photos into products</h2>
        <p className="text-sm text-slate-600">
          Add photos of your products, or a photo of a printed menu or price list (up to {MAX_PHOTOS} at a time). I read the
          names, brands and prices that are visible, and you check everything before it is added. A photo of one product
          becomes that product&apos;s picture. I never make up prices: if none is visible, you type it.
        </p>
        <p className="text-xs text-slate-500">
          Photos are sent to Google&apos;s AI service to be read. Do not include photos of people or customer details. See the{" "}
          <Link to="/privacy" className="underline">privacy notice</Link>.
        </p>

        <div className="flex flex-wrap gap-3">
          {files.map((f, i) => (
            <div key={f.id} className="relative">
              <img src={f.preview} alt={"Photo " + (i + 1)} className="h-24 w-24 rounded-xl border object-cover" />
              <button
                onClick={() => removePhoto(f.id)}
                aria-label={"Remove photo " + (i + 1)}
                className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border bg-white shadow"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {files.length < MAX_PHOTOS && (
            <label className="grid h-24 w-24 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-sage-300 bg-cream text-center text-xs text-slate-600 hover:bg-sage-100">
              <span className="space-y-1">
                <ImagePlus className="mx-auto h-5 w-5" />
                <span className="block">Add photos</span>
              </span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pick} className="sr-only" />
            </label>
          )}
        </div>

        <button
          onClick={readPhotos}
          disabled={busy || files.length === 0}
          className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-forest-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Reading your photos..." : "Read my photos"}
        </button>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {done > 0 && (
          <p className="flex items-center gap-2 text-sm text-green-700">
            <Check className="h-4 w-4" /> Added {done} product{done > 1 ? "s" : ""}. <Link to="/menu" className="underline">Open your menu</Link> to fine-tune them.
          </p>
        )}
      </div>

      <AnimatePresence>
        {rows.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold">Check your {rows.length} items</h3>
              <p className="text-xs text-slate-500">Untick anything you do not want. Prices in Rs. Each line becomes its own item.</p>
            </div>
            {rows.length >= MAX_READ && <p className="rounded-xl bg-amber-50 p-3 text-sm text-slate-900">I read the first {MAX_READ} items. Add these, then take a photo of the rest.</p>}
            <div className="space-y-2">
              {rows.map((r, i) => {
                const bad = r.include && !priceOk(r.price);
                const source = r.photo ? files[r.photo - 1] : null;
                return (
                  <div key={i} className={"flex flex-wrap items-center gap-2 rounded-xl border border-sage-200 p-2 " + (r.include ? "" : "opacity-50")}>
                    <input type="checkbox" checked={r.include} onChange={(e) => update(i, "include", e.target.checked)} aria-label={"Add " + r.name} className="h-4 w-4 accent-forest-800" />
                    {r.kind === "product" && source && (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <img src={source.preview} alt="" className="h-12 w-12 rounded-md border object-cover" />
                        <input type="checkbox" checked={r.attach} onChange={(e) => update(i, "attach", e.target.checked)} className="h-4 w-4 accent-forest-800" />
                        Use photo
                      </label>
                    )}
                    <input className={cell + " min-w-[10rem] flex-1"} value={r.name} maxLength={100} onChange={(e) => update(i, "name", e.target.value)} aria-label="Item name" />
                    <input
                      className={cell + " w-24" + (bad ? " !border-red-500 bg-red-50" : "")}
                      value={r.price}
                      inputMode="decimal"
                      placeholder="Price"
                      onChange={(e) => update(i, "price", e.target.value)}
                      aria-label={"Price for " + r.name}
                    />
                    <input className={cell + " hidden w-32 sm:block"} value={r.category} maxLength={60} placeholder="Category" onChange={(e) => update(i, "category", e.target.value)} aria-label="Category" />
                    <button onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} aria-label={"Remove " + r.name} className="rounded-lg p-1.5 text-slate-500 hover:bg-sage-100">
                      <X className="h-4 w-4" />
                    </button>
                    {r.duplicate && <p className="basis-full pl-6 text-xs text-slate-500">Already on your menu, so it is unticked.</p>}
                  </div>
                );
              })}
            </div>
            {problems > 0 && <p className="text-sm text-red-600">{problems} item{problems > 1 ? "s need" : " needs"} a price or name before you can add them.</p>}
            <button
              onClick={addItems}
              disabled={adding || chosen.length === 0 || problems > 0}
              className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50"
            >
              {adding ? "Adding..." : "Add " + chosen.length + " item" + (chosen.length === 1 ? "" : "s") + " to my menu"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
