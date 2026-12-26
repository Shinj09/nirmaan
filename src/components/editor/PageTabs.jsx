import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { HOME, MAX_PAGES } from "../../templates/sitePages.js";

const inputCls = "w-full min-h-11 border rounded-md px-3 py-2 text-sm";
const small = "inline-flex min-h-11 items-center gap-1 rounded-md border bg-white px-3 text-sm disabled:opacity-40";

/**
 * The website's pages: pick one to edit, add, rename, move or remove pages.
 * @param {{ pages: {slug: string, title: string}[], current: string, address: string, empty: boolean, canPlan: boolean,
 *   onPick: (slug: string) => void, onAdd: (title: string) => void, onRename: (slug: string, title: string) => void,
 *   onMove: (slug: string, dir: number) => void, onRemove: (slug: string) => void, onPlan: () => void }} props
 */
export default function PageTabs({ pages, current, address, empty, canPlan, onPick, onAdd, onRename, onMove, onRemove, onPlan }) {
  const [title, setTitle] = useState("");
  const at = pages.findIndex((p) => p.slug === current);
  const page = pages[at] || pages[0];
  const full = pages.length >= MAX_PAGES;

  function add(e) {
    e.preventDefault();
    if (!title.trim() || full) return;
    onAdd(title);
    setTitle("");
  }

  return (
    <div className="space-y-4 rounded-xl border bg-white p-5">
      <div>
        <h2 className="font-semibold">Pages</h2>
        <p className="text-xs text-slate-500">Pick a page to edit its sections. Visitors see the pages in this order in your menu bar.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Pages">
        {pages.map((p) => (
          <button
            key={p.slug || "home"}
            type="button"
            aria-pressed={p.slug === current}
            onClick={() => onPick(p.slug)}
            className={"min-h-11 max-w-full truncate rounded-md border px-4 text-sm " + (p.slug === current ? "bg-slate-900 text-white" : "bg-white")}
          >
            {p.title || "No name"}
          </button>
        ))}
      </div>

      {canPlan && (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-blue-50 p-3 text-sm text-blue-900">
          <p className="min-w-48 flex-1">Your website is one long page. I can spread your sections over the usual pages for your kind of business. Nothing is deleted.</p>
          <button type="button" onClick={onPlan} className="min-h-11 font-semibold underline">Make pages for me</button>
        </div>
      )}

      {page.slug !== HOME && (
        <div className="space-y-3 border-t pt-4">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Page name</span>
            <input className={inputCls} maxLength={40} value={page.title} onChange={(e) => onRename(page.slug, e.target.value)} />
            <span className="block break-all text-xs text-slate-500">Address: {address}/{page.slug} (stays the same when you change the name, so shared links keep working)</span>
          </label>
          {empty && <p className="text-xs text-amber-800">Visitors do not see this page yet, because it has nothing on it. Add a section below.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={small} disabled={at <= 1} onClick={() => onMove(page.slug, -1)}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Earlier</button>
            <button type="button" className={small} disabled={at === pages.length - 1} onClick={() => onMove(page.slug, 1)}>Later <ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            <button type="button" className={small + " text-red-600"} onClick={() => onRemove(page.slug)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove page</button>
          </div>
        </div>
      )}

      <form onSubmit={add} className="flex gap-2 border-t pt-4">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Name of the new page</span>
          <input className={inputCls} maxLength={40} value={title} disabled={full} onChange={(e) => setTitle(e.target.value)} placeholder={full ? "A website can have " + MAX_PAGES + " pages" : "New page, for example Gallery"} />
        </label>
        <button type="submit" disabled={full || !title.trim()} className={small}><Plus className="h-4 w-4" aria-hidden="true" /> Add page</button>
      </form>
    </div>
  );
}
