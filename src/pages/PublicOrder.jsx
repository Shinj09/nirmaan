import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Clock, Download, MessageCircle, Phone } from "lucide-react";
import QRCode from "qrcode";
import { publicFunction, publicRpc } from "../lib/publicApi.js";
import { cleanRef, waNumber } from "../lib/payments.js";

// /s/:slug/order/:token: a customer's own order. The secret link is the key, so nobody logs in.
// The customer pays the store directly with the store's QR and types the transaction number; the store checks it.

const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const SENTENCE = /^[A-Z][^<>]{3,160}\.$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const TEXT = {
  new: ["Order received", "The store will contact you to confirm."],
  payment_check: ["Waiting for the store", "The store is checking that your payment arrived. This page updates by itself."],
  confirmed: ["Order confirmed", "The store has confirmed your order."],
  preparing: ["Being prepared", "The store is preparing your order."],
  ready: ["Ready", "Your order is ready."],
  delivered: ["Delivered", "Thank you for your order."],
  cancelled: ["Cancelled", "This order was cancelled. If you already paid, contact the store."],
};

export default function PublicOrder() {
  const { slug, token } = useParams();
  const [order, setOrder] = useState(/** @type {any} */ (null));
  const [status, setStatus] = useState("loading");

  const load = useCallback(async () => {
    if (!UUID.test(token ?? "")) return setStatus("notfound");
    const { data, error } = await publicRpc("order_page", { p_token: token });
    // A failed refresh keeps what is already on the screen.
    if (error) return setStatus((s) => (s === "ok" ? s : "failed"));
    if (!data || data.slug !== slug) return setStatus("notfound");
    document.title = `Order #${data.order_no} · ${data.store}`;
    setOrder(data);
    setStatus("ok");
  }, [slug, token]);

  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="light-zone min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto max-w-md space-y-5 px-5 py-8">
        <Link to={`/s/${encodeURIComponent(slug)}`} className="text-sm text-slate-600 underline-offset-2 hover:underline">&larr; Back to the store</Link>
        {status === "loading" && <p className="text-sm text-slate-600">Loading...</p>}
        {status === "notfound" && <p className="rounded-2xl bg-white p-6 text-slate-600 shadow-sm">This order was not found. Check that you have the whole link.</p>}
        {status === "failed" && <p className="rounded-2xl bg-white p-6 text-slate-600 shadow-sm">Could not load the order. <button className="min-h-11 underline" onClick={load}>Try again</button></p>}
        {status === "ok" && order && (
          <>
            <div>
              <p className="text-sm text-slate-600">{order.store}</p>
              <h1 className="text-2xl font-bold">Order #{order.order_no}</h1>
            </div>
            {order.status === "awaiting_payment" ? (order.payment === "whatsapp" ? <Agree order={order} /> : <Pay order={order} token={token} onSent={load} />) : <Progress order={order} />}
            <section className="rounded-2xl bg-white p-5 text-sm shadow-sm">
              <ul className="space-y-1">
                {order.items.map((it, i) => <li key={i} className="flex justify-between gap-3"><span>{it.quantity} x {it.name}</span><span>{money(it.total)}</span></li>)}
              </ul>
              <p className="mt-2 flex justify-between border-t pt-2 font-bold"><span>Total</span><span>{money(order.total)}</span></p>
              <p className="mt-1 text-slate-600">{order.payment === "cod" ? "Cash on delivery" : order.paid ? "Paid" : "Payment not confirmed yet"}</p>
            </section>
            {order.phone && <a href={"tel:" + order.phone.replace(/[^0-9+]/g, "")} className="inline-flex min-h-11 items-center gap-1.5 text-sm underline"><Phone className="h-4 w-4" aria-hidden="true" /> Call the store</a>}
            <p className="text-xs text-slate-500">Keep this page&apos;s link to see your order again. Anyone with the link can open it.</p>
          </>
        )}
      </main>
    </div>
  );
}

function Progress({ order }) {
  const [title, text] = TEXT[order.status] ?? ["Order", ""];
  const Icon = order.status === "payment_check" || order.status === "new" ? Clock : CheckCircle2;
  return (
    <div role="status" className="space-y-2 rounded-2xl bg-white p-6 text-center shadow-sm">
      {order.status !== "cancelled" && <Icon className="mx-auto h-10 w-10 text-emerald-700" aria-hidden="true" />}
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-slate-600">{text}</p>
      {order.status === "payment_check" && order.ref && <p className="text-sm">Transaction number: <b className="break-all">{order.ref}</b></p>}
    </div>
  );
}

// Ordered without paying first: the customer talks to the store, and the store marks the order paid.
function Agree({ order }) {
  if (order.expired) return <p className="rounded-2xl bg-white p-6 text-slate-700 shadow-sm">This order was not confirmed in time. Please order again, or contact the store.</p>;
  const number = waNumber(order.whatsapp);
  const text = ["Hello, I would like to confirm order #" + order.order_no, ...order.items.map((i) => i.quantity + " x " + i.name), "Total: " + money(order.total)].join("\n");
  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 text-center shadow-sm">
      <h2 className="text-lg font-bold">One more step: talk to the store</h2>
      <p className="text-sm text-slate-600">Your order is <b>not confirmed yet</b>. Agree on payment and delivery with the store. This page updates by itself when they confirm.</p>
      {order.hold_until && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Your items are kept for you until <b>{new Date(order.hold_until).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</b>.</p>}
      {number ? (
        <a href={"https://wa.me/" + number + "?text=" + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0f7a43] px-6 py-3 font-semibold text-white">
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> Send the order on WhatsApp
        </a>
      ) : <p className="text-sm">Please call the store to confirm.</p>}
    </section>
  );
}

function Pay({ order, token, onSent }) {
  const [picture, setPicture] = useState("");
  const [ref, setRef] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const qr = order.pay?.qr ?? "";

  useEffect(() => {
    let cancelled = false;
    if (qr) QRCode.toDataURL(qr, { width: 640, margin: 4 }).then((url) => !cancelled && setPicture(url), () => {});
    return () => {
      cancelled = true;
    };
  }, [qr]);

  async function send(e) {
    e.preventDefault();
    const value = cleanRef(ref);
    if (!value) return setError("Please enter the transaction number from your payment app.");
    setBusy(true);
    setError("");
    const { error: failed } = await publicRpc("send_payment", { p_token: token, p_ref: value });
    if (failed) {
      setBusy(false);
      return setError(SENTENCE.test(failed.message) && failed.message !== "Network error." ? failed.message : "Could not send it. Please try again.");
    }
    publicFunction("notify-enquiry", { order: token }); // the store's phone alert; nobody waits for it
    await onSent();
    setBusy(false);
  }

  if (order.expired) return <p className="rounded-2xl bg-white p-6 text-slate-700 shadow-sm">This order was not paid in time. Please order again, or contact the store if you already paid.</p>;
  if (!order.pay) return <p className="rounded-2xl bg-white p-6 text-slate-700 shadow-sm">The store is not taking QR payments right now. Please contact the store about this order.</p>;

  return (
    <section className="space-y-5 rounded-2xl bg-white p-5 shadow-sm">
      {order.problem && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">The store could not find your payment. Check the transaction number and send it again, or call the store. Do not pay twice.</p>}
      <div className="space-y-2 text-center">
        <h2 className="text-lg font-bold">1. Pay {money(order.total)}</h2>
        {order.hold_until && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Your items are kept for you until <b>{new Date(order.hold_until).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</b>. After that the order is cancelled, so please do not pay later than this.</p>}
        {picture && <img src={picture} alt={"Payment QR of " + order.pay.payee} className="mx-auto w-64 max-w-full" />}
        <p className="text-sm">To: <b>{order.pay.payee}</b></p>
        <p className="text-xs text-slate-600">Check this name in your payment app before you pay.</p>
        {picture && <a href={picture} download={"pay-order-" + order.order_no + ".png"} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium"><Download className="h-4 w-4" aria-hidden="true" /> Save QR picture</a>}
        <p className="text-xs text-slate-600">On this phone? Save the picture, then open it from the scan screen of your payment app.</p>
        {order.pay.instructions && <p className="rounded-lg bg-slate-100 p-3 text-sm">{order.pay.instructions}</p>}
      </div>
      <form onSubmit={send} className="space-y-3 border-t pt-4">
        <h2 className="text-lg font-bold">2. Send the transaction number</h2>
        <label className="block space-y-1">
          <span className="text-sm">It is on the receipt in your payment app.</span>
          <input className="min-h-11 w-full rounded-xl border border-slate-300 px-4 py-3" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={50} autoComplete="off" autoCapitalize="characters" aria-label="Transaction number" required />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="min-h-12 w-full rounded-xl bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Sending..." : "I have paid"}</button>
        <p className="text-center text-xs text-slate-500">You pay the store directly. NIRMAAN does not handle the money.</p>
      </form>
    </section>
  );
}
