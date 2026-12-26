import { useState } from "react";
import { supabase } from "../../lib/supabase.js";
import { MEASURES, readChart } from "../../lib/clothing.js";

const input = "min-h-11 w-full rounded-md border px-2 text-sm";
const blank = () => ["S", "M", "L", "XL"].map((size) => ({ size, chest: "", waist: "", hips: "" }));

/** The shop's own size charts. The website's "Find my size" uses only these numbers. */
export default function SizeCharts({ businessId, charts, onChanged }) {
  const [editing, setEditing] = useState(/** @type {null | {id: string, name: string, lines: any[]}} */ (null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (i, field, value) => setEditing((e) => e && { ...e, lines: e.lines.map((l, j) => (j === i ? { ...l, [field]: value } : l)) });

  async function run(query) {
    setBusy(true);
    setError("");
    const { data, error: failed } = await query.select("id");
    setBusy(false);
    if (failed || !data?.length) return setError("Not saved. Please try again.");
    setEditing(null);
    onChanged();
  }
  function save() {
    if (!editing) return;
    if (!editing.name.trim()) return setError("Give the chart a name, such as Women's kurta.");
    const { rows, error: problem } = readChart(editing.lines);
    if (problem) return setError(problem);
    const table = supabase.from("size_charts");
    const value = { name: editing.name.trim(), rows };
    run(editing.id ? table.update(value).eq("id", editing.id) : table.insert({ ...value, business_id: businessId }));
  }

  return (
    <section className="space-y-3 rounded-xl border bg-white p-6">
      <h2 className="text-lg font-semibold">Size charts</h2>
      <p className="text-sm text-slate-600">Customers type their measurements and your website suggests a size from your chart. Choose the chart when you edit an item.</p>
      {charts.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-3 border-t pt-2 text-sm">
          <span>{c.name} <span className="text-slate-500">({c.rows.map((r) => r.size).join(", ")})</span></span>
          <span className="flex gap-3">
            <button type="button" className="min-h-11 underline" onClick={() => { setError(""); setEditing({ id: c.id, name: c.name, lines: c.rows.map((r) => ({ ...r })) }); }}>Edit</button>
            <button type="button" className="min-h-11 text-red-600 underline" disabled={busy}
              onClick={() => window.confirm('Delete the chart "' + c.name + '"? Items that use it keep their sizes.') && run(supabase.from("size_charts").delete().eq("id", c.id))}>Delete</button>
          </span>
        </div>
      ))}
      {!editing && <button type="button" onClick={() => { setError(""); setEditing({ id: "", name: "", lines: blank() }); }} className="min-h-11 rounded-md border px-4 text-sm">New size chart</button>}
      {editing && (
        <div className="space-y-3 border-t pt-3">
          <label className="block text-sm">Name<input className={input} maxLength={40} placeholder="Women's kurta" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
          <p className="text-xs text-slate-600">Smallest size first. Type the <b>largest body, in inches</b>, that each size fits. Leave a column empty if you do not use it.</p>
          <div className="grid grid-cols-4 gap-2 text-xs font-medium text-slate-600"><span>Size</span>{MEASURES.map((m) => <span key={m.id}>{m.label}</span>)}</div>
          {editing.lines.map((l, i) => (
            <div key={i} className="grid grid-cols-4 gap-2">
              <input aria-label={"Size " + (i + 1)} className={input} maxLength={20} value={l.size} onChange={(e) => set(i, "size", e.target.value)} />
              {MEASURES.map((m) => <input key={m.id} aria-label={m.label + " " + (i + 1)} className={input} inputMode="decimal" value={l[m.id] ?? ""} onChange={(e) => set(i, m.id, e.target.value)} />)}
            </div>
          ))}
          <div className="flex flex-wrap gap-2 text-sm">
            {editing.lines.length < 15 && <button type="button" className="min-h-11 rounded-md border px-4" onClick={() => setEditing({ ...editing, lines: [...editing.lines, { size: "" }] })}>Add a line</button>}
            <button type="button" disabled={busy} onClick={save} className="min-h-11 rounded-md bg-slate-900 px-4 text-white disabled:opacity-50">Save chart</button>
            <button type="button" onClick={() => { setEditing(null); setError(""); }} className="min-h-11 px-2 underline">Cancel</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
