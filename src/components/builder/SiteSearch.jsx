import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { searchSite } from "../../lib/siteSearch.js";
import { formatPrice, safeImage } from "./siteLook.js";
import { productPhotos } from "../../lib/products.js";

// The search box at the top of every business website: items, and text on any page.
export default function SiteSearch({ site, products, link, onPick, className = "" }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const list = useRef(/** @type {HTMLDivElement | null} */ (null));
  const { items, places } = searchSite(site, products, query);
  const typed = query.trim() !== "";
  const row = "flex min-h-11 items-center gap-3 px-4 py-2 text-left hover:bg-slate-100 focus:bg-slate-100";

  function picked(id) {
    onPick(id);
    setQuery("");
    setOpen(false);
  }

  return (
    <form
      role="search"
      className={"relative " + className}
      onSubmit={(e) => {
        e.preventDefault();
        list.current?.querySelector("a")?.click();
      }}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        type="search"
        value={query}
        maxLength={60}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        aria-label="Search this website"
        placeholder={products.length ? "Search items" : "Search"}
        autoComplete="off"
        className="h-11 w-full rounded-full border border-slate-300 bg-white pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-500"
      />
      {open && typed && (
        <div ref={list} className="absolute inset-x-0 top-full z-40 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border bg-white py-2 text-sm text-slate-900 shadow-xl">
          {items.map((p) => {
            const img = safeImage(productPhotos(p)[0] || "");
            return (
              <a key={p.id} href={link("#item-" + p.id)} onClick={() => picked(p.id)} className={row}>
                {img && <img src={img} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />}
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="shrink-0 font-semibold">{formatPrice(p.price)}</span>
              </a>
            );
          })}
          {places.map((p) => (
            <a key={p.anchor} href={link(p.anchor)} onClick={() => picked("")} className={row}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.title}{p.page && p.page !== "Home" && p.page !== p.title && <span className="font-normal text-slate-500"> · {p.page}</span>}</span>
                {p.text && <span className="block truncate text-xs text-slate-500">{p.text}</span>}
              </span>
            </a>
          ))}
          {items.length + places.length === 0 && <p role="status" className="px-4 py-2 text-slate-600">Nothing found for "{query.trim()}".</p>}
        </div>
      )}
    </form>
  );
}
