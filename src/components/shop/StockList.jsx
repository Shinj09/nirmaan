import { useState } from "react";
import { supabase } from "../../lib/supabase.js";
import { optionName } from "../../lib/clothing.js";

/** Pieces of each size and colour, with one-tap changes for sales in the shop. Any team member can use it. */
export default function StockList({ variants, onChanged }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const lines = [...variants].sort((a, b) => a.sort_order - b.sort_order);
  const total = lines.reduce((n, v) => n + v.stock, 0);

  async function change(v, by) {
    setBusy(v.id);
    setError("");
    const { error: failed } = await supabase.rpc("change_stock", { p_variant: v.id, p_by: by });
    if (failed) setError(failed.code === "22023" || failed.code === "42501" ? failed.message : "Not saved. Please try again.");
    await onChanged();
    setBusy("");
  }

  return (
    <details className="mt-2 text-sm">
      <summary className="min-h-11 cursor-pointer py-2.5 font-medium">{total} pieces in {lines.length} {lines.length === 1 ? "kind" : "kinds"}</summary>
      <ul className="space-y-1">
        {lines.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-1">
            <span>{optionName(v)}: <b className={v.stock === 0 ? "text-red-600" : v.stock < 3 ? "text-amber-800" : ""}>{v.stock}</b></span>
            <span className="flex gap-1.5">
              <button type="button" disabled={busy !== "" || v.stock === 0} onClick={() => change(v, -1)} aria-label={"Sold 1 " + optionName(v)} className="min-h-11 rounded-md border px-3 disabled:opacity-40">Sold 1</button>
              <button type="button" disabled={busy !== ""} onClick={() => change(v, 1)} aria-label={"Add 1 " + optionName(v)} className="min-h-11 rounded-md border px-3 disabled:opacity-40">+1</button>
            </span>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </details>
  );
}
