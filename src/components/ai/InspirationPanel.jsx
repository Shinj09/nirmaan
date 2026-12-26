import { useState } from "react";
import { ImagePlus, Link2, Palette, X } from "lucide-react";
import { callBuilder } from "../../lib/aiBuilderApi.js";
import { LAYOUT_OPTIONS, cleanLayout, layoutLabel } from "../../templates/siteLayout.js";
import { prepareImageForAi, validateImageFile } from "../../utils/imageUpload.js";

const MAX_SHOTS = 2;
const SECTION_NAMES = {
  hero: "Banner",
  about: "About",
  highlights: "Highlights",
  gallery: "Gallery",
  itemList: "Menu list",
  hours: "Hours",
  contact: "Contact",
  services: "Services",
  steps: "Steps",
  team: "Team",
  testimonials: "Reviews",
  faq: "Questions",
  stats: "Key numbers",
  notices: "Notices",
  cta: "Call to action",
  enquiry: "Enquiry form",
  productGrid: "Item list",
  categoryTiles: "Category tiles",
  promoBanner: "Offer banner",
};

// Optional: "I like this website". The AI studies its STYLE (colours, mood, layout) from a link or
// screenshots and passes that brief to the website builder. Words, logos and photos are never copied.
export default function InspirationPanel({ business, brief, setBrief }) {
  const [url, setUrl] = useState("");
  const [shots, setShots] = useState([]); // File[]
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function pick(e) {
    const chosen = Array.from(e.target.files || []);
    e.target.value = "";
    setError("");
    const next = [];
    for (const file of chosen.slice(0, Math.max(0, MAX_SHOTS - shots.length))) {
      const problem = validateImageFile(file);
      if (problem) setError(problem);
      else next.push(file);
    }
    setShots((s) => [...s, ...next]);
  }

  async function study() {
    setBusy(true);
    setError("");
    let images;
    try {
      images = await Promise.all(shots.map((f) => prepareImageForAi(f, 1280)));
    } catch (e) {
      setBusy(false);
      return setError(e.message);
    }
    const res = await callBuilder({
      business_id: business.id,
      mode: "inspire",
      url: url.trim() || undefined,
      images: images.length ? images : undefined,
    });
    setBusy(false);
    if (res.error) return setError(res.error);
    setBrief(res.data.brief);
  }

  const input = "rounded-xl border border-sage-300 bg-cream px-3 py-2 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";

  const layout = cleanLayout(brief?.layout);
  const looks = LAYOUT_OPTIONS.filter((o) => layout[o.key]).map((o) => [o.label, layoutLabel(o.key, layout[o.key])]);

  return (
    <section className="space-y-3 rounded-3xl border border-sage-200 bg-white p-5 shadow-sm" aria-label="Inspiration">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Palette className="h-4 w-4 text-amber-600" /> Inspiration <span className="text-xs font-normal text-slate-500">(optional)</span></h2>
        <p className="text-sm text-slate-600">
          Show me a website you like. Your website takes on its <strong>style</strong>: colours, banner, menu, boxes, spacing and kinds of pages. Its words, logo, photos and prices are never copied, so it looks related, not identical.
        </p>
      </div>

      {brief ? (
        <div className="space-y-3 rounded-2xl bg-cream p-4 text-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium">Style taken from {brief.source}</p>
            <button onClick={() => setBrief(null)} className="inline-flex items-center gap-1 text-xs text-slate-600 hover:underline">
              <X className="h-3.5 w-3.5" /> Remove
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {brief.palette && (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs"><span className="h-5 w-5 rounded-full border" style={{ backgroundColor: brief.palette.primary }} /> {brief.palette.primary}</span>
                <span className="inline-flex items-center gap-1.5 text-xs"><span className="h-5 w-5 rounded-full border" style={{ backgroundColor: brief.palette.accent }} /> {brief.palette.accent}</span>
              </>
            )}
            {brief.fontStyle && <span className="rounded-full bg-white px-2.5 py-1 text-xs">{brief.fontStyle} font</span>}
            {brief.mood.map((m) => <span key={m} className="rounded-full bg-white px-2.5 py-1 text-xs">{m}</span>)}
          </div>
          {looks.length > 0 && (
            <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
              {looks.map(([label, value]) => (
                <div key={label} className="flex gap-1.5"><dt className="text-slate-600">{label}:</dt><dd className="font-medium">{value}</dd></div>
              ))}
            </dl>
          )}
          {brief.pages?.length > 0 && <p className="text-xs text-slate-600">Kinds of pages: {brief.pages.join(", ")}</p>}
          {brief.fromLink && (
            <p className="rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-900">
              From a link I read the page&apos;s text and code, not a picture of it, so the look may be off. For a closer match, remove this and add a screenshot.
            </p>
          )}
          {brief.sectionOrder.length > 0 && (
            <p className="text-xs text-slate-600">Section order: {brief.sectionOrder.map((t) => SECTION_NAMES[t] || t).join(" → ")}</p>
          )}
          {brief.layoutNotes.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-700">
              {brief.layoutNotes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}
          {brief.features.length > 0 && (
            <p className="text-xs text-slate-600">
              Features I noticed: {brief.features.join(", ")}. Not all of these can be built yet; the style above is used now.
            </p>
          )}
          <p className="text-xs text-slate-500">Now chat below. The builder will use this style, and ask fewer questions.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-[14rem] flex-1 items-center gap-2">
              <Link2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Website address, for example example.com"
                aria-label="Website address"
                maxLength={300}
                className={input + " w-full"}
              />
            </label>
            {shots.length < MAX_SHOTS && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sage-300 bg-white px-3 py-2 text-sm hover:bg-sage-100">
                <ImagePlus className="h-4 w-4" /> Add screenshot
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pick} className="sr-only" />
              </label>
            )}
            <button
              onClick={study}
              disabled={busy || (!url.trim() && shots.length === 0)}
              className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50"
            >
              {busy ? "Studying..." : "Study this style"}
            </button>
          </div>
          {shots.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              {shots.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1">
                  {f.name.slice(0, 24)}
                  <button onClick={() => setShots((s) => s.filter((_, idx) => idx !== i))} aria-label={"Remove " + f.name}><X className="h-3 w-3" /></button>
                </span>
              ))}
            </p>
          )}
          <p className="text-xs text-slate-500">
            Tip: a <strong>screenshot</strong> gives the closest match, because I can see the design. From a link alone I read mostly text, and some sites block that.
            Screenshots and links are sent to Google&apos;s AI service.
          </p>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
