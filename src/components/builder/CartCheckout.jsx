import { useState } from "react";
import { motion } from "motion/react";
import { X, Minus, Plus } from "lucide-react";

const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const digitsOnly = (s) => (s || "").replace(/[^0-9]/g, "");

export default function CartCheckout({
  lines, total, theme, whatsapp, onChangeQty, onClose, onPlaceOrder, onDone, payments = { cod: true, qr: false },
}) {
  const [form, setForm] = useState({ name: "", phone: "", address: "", note: "" });
  const [payment, setPayment] = useState(payments.qr ? "qr" : "cod");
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
    <motion.div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 space-y-4 text-slate-900" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}>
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
            {payments.cod && payments.qr ? (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Payment</legend>
                {[["qr", "Pay now with QR"], ["cod", "Agree with the store on WhatsApp"]].map(([value, label]) => (
                  <label key={value} className="flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm">
                    <input type="radio" name="payment" value={value} checked={payment === value} onChange={() => setPayment(value)} />
                    {label}
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="text-sm text-slate-600">{payments.qr ? "Payment: pay now with QR. The next page shows the store's QR." : "The next page opens WhatsApp. The store confirms your order there."}</p>
            )}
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
      </motion.div>
    </motion.div>
  );
}