import { useState } from "react";
import { addPairs } from "../../lib/clothing.js";

const input = "min-h-11 w-full rounded-md border px-3";

/** The part of the item form for sizes, colours and how many pieces there are of each. */
export default function SizesEditor({ lines, onChange, charts, chartId, onChart }) {
  const [sizes, setSizes] = useState("");
  const [colours, setColours] = useState("");
  const set = (key, field, value) => onChange(lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)));

  function add() {
    onChange(addPairs(lines, sizes, colours));
    setSizes("");
    setColours("");
  }
  // Enter would save the whole item, so here it adds to the list.
  const onEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  };

  return (
    <fieldset className="space-y-3 rounded-lg border p-4">
      <legend className="px-1 text-sm font-medium text-slate-700">Sizes, colours and pieces (optional)</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">Sizes<input className={input} placeholder="S, M, L, XL" value={sizes} onChange={(e) => setSizes(e.target.value)} onKeyDown={onEnter} /></label>
        <label className="block text-sm">Colours<input className={input} placeholder="Red, Blue" value={colours} onChange={(e) => setColours(e.target.value)} onKeyDown={onEnter} /></label>
      </div>
      <button type="button" onClick={add} disabled={!sizes.trim() && !colours.trim()} className="min-h-11 rounded-md border px-4 text-sm disabled:opacity-50">Put in the list</button>
      {lines.length > 0 && (
        <ul className="space-y-2">
          {lines.map((l, i) => (
            <li key={l.key} className="grid grid-cols-[1fr_1fr_5rem_auto] items-center gap-2 text-sm">
              <input aria-label={"Size, line " + (i + 1)} className={input} value={l.size} maxLength={20} placeholder="Size" onChange={(e) => set(l.key, "size", e.target.value)} />
              <input aria-label={"Colour, line " + (i + 1)} className={input} value={l.colour} maxLength={30} placeholder="Colour" onChange={(e) => set(l.key, "colour", e.target.value)} />
              <input aria-label={"Pieces, line " + (i + 1)} className={input} value={l.stock} inputMode="numeric" maxLength={5} placeholder="Pieces" onChange={(e) => set(l.key, "stock", e.target.value)} />
              <button type="button" aria-label={"Remove line " + (i + 1)} onClick={() => onChange(lines.filter((x) => x.key !== l.key))} className="min-h-11 px-2 text-red-600">✕</button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">
        Website orders lower the count, and a cancelled order puts it back. Unpaid QR orders keep their pieces for 2 hours.
        For a sale in your shop, tap &quot;Sold 1&quot; in the list below. Every size has the same price.
      </p>
      {lines.length > 0 && (
        <label className="block text-sm">Size chart for &quot;Find my size&quot;
          <select className={input + " bg-white"} value={chartId} onChange={(e) => onChart(e.target.value)}>
            <option value="">No chart</option>
            {charts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {charts.length === 0 && <span className="mt-1 block text-xs text-slate-500">Add a chart at the bottom of this page first.</span>}
        </label>
      )}
    </fieldset>
  );
}
