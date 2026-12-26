import { useId, useState } from "react";
import { Minus, Plus, Ruler } from "lucide-react";
import { buttonLook } from "./siteLook.js";
import { MEASURES, cartKey, chartRows, productOptions, suggestSize } from "../../lib/clothing.js";

const MINE = "nirmaan:my-measurements";
function saved() {
  try {
    return JSON.parse(localStorage.getItem(MINE) || "{}") ?? {};
  } catch {
    return {};
  }
}

const unique = (list) => [...new Set(list.filter(Boolean))];

function Choice({ label, values, picked, canPick, onPick, theme }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 text-xs text-slate-500">{label}</span>
      {values.map((v) => (
        <button key={v} type="button" aria-pressed={v === picked} disabled={!canPick(v)} onClick={() => onPick(v === picked ? "" : v)}
          style={v === picked ? { backgroundColor: theme.primaryColor, borderColor: theme.primaryColor, color: theme.onPrimary || "#ffffff" } : undefined}
          className="min-h-11 min-w-11 rounded-lg border border-slate-300 px-3 text-sm font-medium disabled:border-dashed disabled:text-slate-400 disabled:line-through">
          {v}
        </button>
      ))}
    </div>
  );
}

// The customer's measurements stay on their own phone: they are never sent anywhere.
function FindMySize({ rows, options, onPick }) {
  const id = useId();
  const [body, setBody] = useState(saved);
  const used = MEASURES.filter((m) => rows.some((r) => r[m.id] !== undefined));
  const size = suggestSize(rows, body);
  const match = size ? options.filter((o) => o.size.toLowerCase() === size.toLowerCase()) : [];
  const available = match.find((o) => o.left > 0);

  function change(measure, value) {
    const next = { ...body, [measure]: value };
    setBody(next);
    try {
      localStorage.setItem(MINE, JSON.stringify(next));
    } catch { /* private window: it still works for this item */ }
  }

  return (
    <details className="rounded-lg bg-slate-50 px-3 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 font-medium"><Ruler className="h-4 w-4" aria-hidden="true" /> Find my size</summary>
      <div className="space-y-2 pb-3">
        <div className="flex flex-wrap gap-2">
          {used.map((m) => (
            <label key={m.id} htmlFor={id + m.id} className="space-y-1">
              <span className="block text-xs text-slate-600">{m.label} (inches)</span>
              <input id={id + m.id} type="number" inputMode="decimal" min="5" max="100" step="any" value={body[m.id] ?? ""}
                onChange={(e) => change(m.id, e.target.value)} className="min-h-11 w-28 rounded-md border border-slate-300 bg-white px-3" />
            </label>
          ))}
        </div>
        <p role="status">
          {size === null && "Measure around your body and type the numbers."}
          {size === "" && "This is larger than every size on the shop's chart. Please ask the shop."}
          {size && (available ? <>The shop&apos;s chart suggests <b>{size}</b>. </> : match.length ? <>The shop&apos;s chart suggests <b>{size}</b>, but it is sold out.</> : <>The shop&apos;s chart suggests <b>{size}</b>, but this item does not come in it.</>)}
          {available && <button type="button" onClick={() => onPick(available)} className="min-h-11 font-semibold underline">Choose {size}</button>}
        </p>
        <p className="text-xs text-slate-500">Your numbers stay on this device. Fit can differ between styles.</p>
      </div>
    </details>
  );
}

/** Size and colour buttons, the "Find my size" helper and the Add button of an item that has sizes or colours. */
export default function ProductOptions({ p, theme, ordering, cart, onAdd, onRemove }) {
  const options = productOptions(p);
  const sizes = unique(options.map((o) => o.size));
  const colours = unique(options.map((o) => o.colour));
  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : "");
  const [colour, setColour] = useState(colours.length === 1 ? colours[0] : "");
  const rows = chartRows(p);
  const has = (s, c) => options.some((o) => o.left > 0 && (!s || o.size === s) && (!c || o.colour === c));
  const picked = options.find((o) => o.size === size && o.colour === colour && o.left > 0);
  const key = picked ? cartKey(p.id, picked.id) : "";
  const qty = cart[key] || 0;
  const missing = [sizes.length && !size && "size", colours.length && !colour && "colour"].filter(Boolean).join(" and ");
  const look = buttonLook(theme);

  return (
    <div className="space-y-3 px-5 pb-5">
      {sizes.length > 0 && <Choice label="Size" values={sizes} picked={size} canPick={(s) => has(s, colour) || s === size} onPick={setSize} theme={theme} />}
      {colours.length > 0 && <Choice label="Colour" values={colours} picked={colour} canPick={(c) => has(size, c) || c === colour} onPick={setColour} theme={theme} />}
      {rows.length > 0 && sizes.length > 0 && (
        <FindMySize rows={rows} options={options.filter((o) => !colour || o.colour === colour)} onPick={(o) => setSize(o.size)} />
      )}
      {ordering && (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-slate-600" role="status">
            {picked ? (picked.left < 4 ? "Only " + picked.left + " left" : "") : missing ? "Choose a " + missing : "Not available together"}
          </span>
          {qty > 0 ? (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => onRemove(key)} className="grid h-11 w-11 place-items-center rounded-full border" aria-label="Remove one"><Minus className="h-4 w-4" /></button>
              <span className="w-6 text-center text-sm">{qty}</span>
              <button type="button" onClick={() => onAdd(key)} disabled={picked && picked.left < 5 && qty >= picked.left} className="grid h-11 w-11 place-items-center rounded-full border disabled:opacity-40" aria-label="Add one"><Plus className="h-4 w-4" /></button>
            </div>
          ) : (
            <button type="button" onClick={() => onAdd(key)} disabled={!picked} style={look.style} className={"min-h-11 px-5 text-sm disabled:opacity-50 " + look.className}>Add</button>
          )}
        </div>
      )}
    </div>
  );
}
