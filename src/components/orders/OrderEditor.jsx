import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { addChoices, canChangeItems, checkOrderEdit, linesTotal, toLines } from "../../lib/orders.js";

const input = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

// Corrects one order: the customer's details, and its items while the amount is still open.
export default function OrderEditor({ order, onClose, onSaved }) {
  const [form, setForm] = useState({ name: order.customer_name, phone: order.customer_phone, address: order.delivery_address, note: order.note });
  const [lines, setLines] = useState(() => /** @type {any[]} */ (toLines(order)));
  const [choices, setChoices] = useState(/** @type {ReturnType<typeof addChoices>} */ ([]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const itemsOpen = canChangeItems(order);

  useEffect(() => {
    if (!itemsOpen) return;
    let alive = true;
    supabase
      .from("products")
      .select("id, name, price, product_variants(id, size, colour, sort_order)")
      .eq("business_id", order.business_id)
      .order("sort_order")
      .limit(500)
      .then(({ data }) => alive && setChoices(addChoices(data ?? [])));
    return () => {
      alive = false;
    };
  }, [itemsOpen, order.business_id]);

  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });
  const setQuantity = (key, quantity) => setLines((all) => all.map((l) => (l.key === key ? { ...l, quantity } : l)));

  function add(value) {
    const c = choices.find((x) => x.value === value);
    if (!c) return;
    setLines((all) => {
      const same = all.find((l) => l.key === c.value);
      if (same) return all.map((l) => (l === same ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l));
      return [...all, { key: c.value, name: c.label, price: c.price, quantity: "1", product_id: c.product_id, variant_id: c.variant_id }];
    });
  }

  async function save(e) {
    e.preventDefault();
    const checked = checkOrderEdit(order, form, lines);
    if (checked.ok === false) return setError(checked.error);
    setBusy(true);
    setError("");
    const { error: failed } = await supabase.rpc("edit_order", checked.args);
    setBusy(false);
    if (failed) return setError(failed.code === "PGRST202" ? "Editing orders is not on the server yet." : failed.message);
    onSaved();
  }

  return (
    <form onSubmit={save} className="space-y-3 border-t pt-3" aria-label={"Edit order " + order.order_no}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Customer name<input className={input} maxLength={100} {...field("name")} /></label>
        <label className="text-sm">Phone<input className={input} type="tel" maxLength={20} {...field("phone")} /></label>
      </div>
      <label className="block text-sm">Delivery address<input className={input} maxLength={300} {...field("address")} /></label>
      <label className="block text-sm">Note<input className={input} maxLength={300} {...field("note")} /></label>

      {itemsOpen ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Items</legend>
          {lines.map((l) => (
            <div key={l.key} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 break-words">{l.name} <span className="whitespace-nowrap text-slate-600">{money(l.price)}</span></span>
              <input className={input + " !w-20"} type="number" inputMode="numeric" min={1} max={50} value={l.quantity} onChange={(e) => setQuantity(l.key, e.target.value)} aria-label={"Quantity of " + l.name} />
              <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-red-600" onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))} aria-label={"Remove " + l.name}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
          {choices.length > 0 && (
            <select className={input} value="" onChange={(e) => add(e.target.value)} aria-label="Add an item">
              <option value="">Add an item...</option>
              {choices.map((c) => <option key={c.value} value={c.value}>{c.label} - {money(c.price)}</option>)}
            </select>
          )}
          <p className="flex justify-between border-t pt-2 text-sm font-bold"><span>New total</span><span>{money(linesTotal(lines))}</span></p>
        </fieldset>
      ) : (
        <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">The customer paid, or sent a payment, for this amount. So the items cannot change.</p>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className="min-h-11 rounded-md bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? "Saving..." : "Save changes"}</button>
        <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-md border px-4 py-2 text-sm disabled:opacity-50">Close without saving</button>
      </div>
      <p className="text-xs text-slate-600">The customer is not told by itself. Call them if something changed.</p>
    </form>
  );
}
