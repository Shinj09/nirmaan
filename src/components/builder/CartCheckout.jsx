import { useState } from "react";
import { X, Minus, Plus } from "lucide-react";

const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const digitsOnly = (s) => (s || "").replace(/[^0-9]/g, "");

export default function CartCheckout({
  lines, total, theme, whatsapp, onChangeQty, onClose, onPlaceOrder, onDone, payments = { cod: true, qr: false, methods: [] },
}) {
  const [form, setForm] = useState({ name: "", phone: "", address: "", note: "" });
  // One choice per way to pay. "qr" stands for paying first when the names are not known.
  const named = payments.qr ? payments.methods ?? [] : [];
  const choices = [
    ...(payments.qr ? (named.length ? named.map((m) => [m.id, m.name]) : [["qr", "Pay now"]]) : []),
    ...(payments.cod || !payments.qr ? [["cod", "Agree with the store on WhatsApp"]] : []),
  ];
  const [choice, setChoice] = useState(choices[0][0]);
  const payment = choice === "cod" ? "cod" : "qr";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await onPlaceOrder({
      ...form,
      payment,
      method: named.some((m) => m.id === choice) ? choice : undefined,
      items: lines.map((l) => ({ product_id: l.productId ?? l.id, quantity: l.qty, ...(l.optionId ? { variant_id: l.optionId } : {}) })),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (res.paying) return; // the order's own page opens, with the payment QR
    setDone({ orderNo: res.orderNo, total: res.total, lines, name: form.name, address: form.address });
    onDone();
  }

  const wa = digitsOnly(whatsapp);
  let waLink = "";
  if (done && wa) {
    const text =
      "New order #" + done.orderNo + "\n" +
      done.lines.map((l) => l.qty + " x " + l.name).join("\n") +
      "\nTotal: " + money(done.total) +
      "\nName: " + done.name +
      "\nAddress: " + done.address;
    waLink = "https://wa.me/" + wa + "?text=" + encodeURIComponent(text);
  }

  return (
    <div className="site-fade fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
      <div className="site-rise bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 space-y-4 text-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{done ? "Order sent" : "Your order"}</h2>
          <button onClick={onClose} aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        {done ? (
          <div className="space-y-4">
            <p>
              Thank you! Your order number is <b>#{done.orderNo}</b>. The total is{" "}
              <b>{money(done.total)}</b>. It is not confirmed yet: the store will contact you first.
            </p>
            {waLink && (
              <a
                href={waLink}
                target="_blank"
                rel="noreferrer"
                style={{ backgroundColor: "#0f7a43" }}
                className="block text-center text-white rounded-md py-2 font-semibold"
              >
                Send order details on WhatsApp (faster confirmation)
              </a>
            )}
            <button onClick={onClose} className="w-full border rounded-md py-2">Close</button>
          </div>
        ) : lines.length === 0 ? (
          <p className="text-slate-600">Your cart is empty.</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              {lines.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex-1">{l.name}</span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => onChangeQty(l.id, -1)} className="border rounded-full p-1" aria-label="Remove one">
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-5 text-center">{l.qty}</span>
                    <button type="button" onClick={() => onChangeQty(l.id, 1)} className="border rounded-full p-1" aria-label="Add one">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <span className="w-20 text-right">{money(l.price * l.qty)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold border-t pt-2">
                <span>Total</span>
                <span style={{ color: theme.headingColor || theme.primaryColor }}>{money(total)}</span>
              </div>
            </div>

            <input className="w-full border rounded-md px-3 py-2" placeholder="Your name"
              value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={100} required />
            <input className="w-full border rounded-md px-3 py-2" type="tel" placeholder="Phone number (e.g. 98XXXXXXXX)"
              value={form.phone} onChange={(e) => update("phone", e.target.value)} maxLength={20} required />
            <textarea className="w-full border rounded-md px-3 py-2" rows={2} placeholder="Delivery address"
              value={form.address} onChange={(e) => update("address", e.target.value)} maxLength={300} required />
            <input className="w-full border rounded-md px-3 py-2" placeholder="Note (optional)"
              value={form.note} onChange={(e) => update("note", e.target.value)} maxLength={300} />
            {choices.length > 1 && (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">How do you want to pay?</legend>
                {choices.map(([value, label]) => (
                  <label key={value} className="flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm">
                    <input type="radio" name="payment" value={value} checked={choice === value} onChange={() => setChoice(value)} />
                    <span className="min-w-0 break-words">{label}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <p className="text-sm text-slate-600">
              {payment === "cod" ? "The next page opens WhatsApp. The store confirms your order there."
                : (choices.length === 1 && named.length ? "Payment: " + named[0].name + ". " : "") + "The next page shows how to pay the store. You pay in your own app, then send the transaction number or a screenshot."}
            </p>
            <p className="text-xs text-slate-500">
              By placing this order you agree that the store may use your name, phone number and address to deliver it
              and to contact you about it.{" "}
              <a href="/privacy" target="_blank" rel="noreferrer" className="underline">Privacy notice</a>
            </p>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              disabled={busy}
              style={{ backgroundColor: theme.primaryColor, color: theme.onPrimary || "#ffffff" }}
              className="w-full rounded-md py-3 font-semibold disabled:opacity-50"
            >
              {busy ? "Please wait..." : (payment === "qr" ? "Continue to payment · " : "Continue to WhatsApp · ") + money(total)}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}