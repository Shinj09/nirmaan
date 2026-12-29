import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { CheckCircle2, Clock, MessageCircle, Phone, XCircle } from "lucide-react";
import { publicRpc } from "../lib/publicApi.js";
import { isWaitingForCheck, money, waLink } from "../lib/payments.js";
import { Claim, Pay } from "../components/orders/PayPanel.jsx";

// /s/:slug/order/:token: a customer's own order. The secret link is the key, so nobody logs in.
// The customer pays the store directly and sends the transaction number or a screenshot; the store checks it.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const STEPS = ["Payment", "Confirmed", "Preparing", "Ready", "Delivered"];
const STEP_OF = { confirmed: 2, preparing: 3, ready: 4, delivered: 5 };

/** What the customer should know now: the payment first while it is open, then the order. @returns {[string, string, "wait" | "good" | "bad"]} */
export function orderNews(o) {
  if (o.status === "cancelled") {
    return ["Order cancelled", o.payment_status === "refunded" ? "The store wrote down that your money was given back." : "This order was cancelled. If you already paid, contact the store.", "bad"];
  }
  if (o.expired) return ["Order closed", "This order was not confirmed in time. Please order again, or contact the store if you already paid.", "bad"];
  if (o.payment_status === "refunded") return ["Money given back", "The store wrote down a refund of " + money(o.refunded_amount) + "." + (Number(o.due) > 0 ? " " + money(o.due) + " is to pay for this order." : ""), Number(o.due) > 0 ? "wait" : "good"];
  if (o.payment_status === "payment_submitted") return ["Payment details sent", "The store has to check that your payment arrived. " + (["awaiting_payment", "payment_check"].includes(o.status) ? "Your order is not confirmed yet. " : "") + "This page updates by itself.", "wait"];
  if (o.payment_status === "verification_pending") return ["The store is checking your payment", "This page updates by itself.", "wait"];
  if (o.payment_status === "payment_rejected") return ["Payment not accepted", "Look at the reason below, then send the right details. Do not pay twice.", "bad"];
  if (o.payment_status === "partially_paid") return ["Part of your payment arrived", money(o.paid_amount) + " arrived. " + money(o.due) + " is still to pay.", "wait"];
  switch (o.status) {
    case "awaiting_payment": return o.paid ? ["Payment confirmed", "The store will confirm your order.", "wait"] : ["Waiting for your payment", "Your order is not confirmed yet.", "wait"];
    case "payment_check": return ["The store is checking your payment", "This page updates by itself.", "wait"];
    case "new": return [o.paid ? "Payment confirmed" : "Order received", "The store will confirm your order.", "wait"];
    case "confirmed": return ["Order confirmed", o.paid ? "Your payment arrived and the store has confirmed your order." : "The store has confirmed your order.", "good"];
    case "preparing": return ["Being prepared", "The store is preparing your order.", "good"];
    case "ready": return ["Ready", "Your order is ready.", "good"];
    case "delivered": return ["Completed", "Thank you for your order.", "good"];
    default: return ["Order", "", "wait"];
  }
}

/** Nothing on the page can change any more, so it stops asking. */
const isFinished = (o) => o.expired || o.status === "cancelled" || (o.status === "delivered" && !o.pay && !isWaitingForCheck(o));

export default function PublicOrder() {
  const { slug, token } = useParams();
  // The name is not on this page, because anyone with the link can open it. The browser that ordered still knows it.
  const { name = "", method = "" } = useLocation().state ?? {};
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

  const done = Boolean(order && isFinished(order));
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 20000);
    return () => clearInterval(timer);
  }, [load, done]);

  const checking = Boolean(order && order.claim && isWaitingForCheck(order));
  const agree = Boolean(order && order.status === "awaiting_payment" && order.payment === "whatsapp" && !order.expired && order.payment_status === "unpaid");
  const chat = order ? waLink(order.whatsapp, `Hello ${order.store}, I have a question about order #${order.order_no} (${money(order.total)}).`) : "";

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
            <News order={order} />
            {checking && <Claim order={order} token={token} name={name} onSent={load} />}
            {agree && !checking && <Agree order={order} />}
            {order.pay && !checking && (agree ? (
              <details className="rounded-2xl bg-white shadow-sm">
                <summary className="flex min-h-12 cursor-pointer items-center px-5 py-3 text-sm font-semibold">Pay now instead</summary>
                <Pay order={order} token={token} first={method} onSent={load} />
              </details>
            ) : <Pay order={order} token={token} first={method} onSent={load} />)}
            {order.payment === "qr" && order.status === "awaiting_payment" && !order.expired && !order.pay && (
              <p className="rounded-2xl bg-white p-6 text-slate-700 shadow-sm">The store is not taking payments here right now. Please contact the store about this order.</p>
            )}
            <section className="rounded-2xl bg-white p-5 text-sm shadow-sm">
              <ul className="space-y-1">
                {order.items.map((it, i) => <li key={i} className="flex justify-between gap-3"><span>{it.quantity} x {it.name}</span><span>{money(it.total)}</span></li>)}
              </ul>
              <p className="mt-2 flex justify-between border-t pt-2 font-bold"><span>Total</span><span>{money(order.total)}</span></p>
              {Number(order.paid_amount) > 0 && <p className="mt-1 flex justify-between"><span>Paid</span><span>{money(order.paid_amount)}</span></p>}
              {Number(order.refunded_amount) > 0 && <p className="mt-1 flex justify-between"><span>Given back</span><span>{money(order.refunded_amount)}</span></p>}
              {order.status !== "cancelled" && Number(order.paid_amount) > 0 && Number(order.due) > 0 && <p className="mt-1 flex justify-between font-bold"><span>Still to pay</span><span>{money(order.due)}</span></p>}
              {!Number(order.paid_amount) && <p className="mt-1 text-slate-600">{order.payment === "cod" ? "Cash on delivery" : order.paid ? "Paid" : "Payment not confirmed yet"}</p>}
            </section>
            <div className="flex flex-wrap gap-x-5">
              {order.phone && <a href={"tel:" + order.phone.replace(/[^0-9+]/g, "")} className="inline-flex min-h-11 items-center gap-1.5 text-sm underline"><Phone className="h-4 w-4" aria-hidden="true" /> Call the store</a>}
              {chat && <a href={chat} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm underline"><MessageCircle className="h-4 w-4" aria-hidden="true" /> Message the store on WhatsApp</a>}
            </div>
            <p className="text-xs text-slate-500">Keep this page&apos;s link to see your order again. Anyone with the link can open it.</p>
          </>
        )}
      </main>
    </div>
  );
}

function News({ order }) {
  const [title, text, tone] = orderNews(order);
  const Icon = tone === "good" ? CheckCircle2 : tone === "bad" ? XCircle : Clock;
  const open = order.status !== "cancelled" && !order.expired;
  // Paid but not confirmed yet: the first step is done.
  const step = STEP_OF[order.status] ?? (order.paid ? 1 : 0);
  return (
    <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <div role="status" className="space-y-2 text-center">
        <Icon className={"mx-auto h-10 w-10 " + (tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-red-700" : "text-amber-700")} aria-hidden="true" />
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-slate-600">{text}</p>
        {order.payment_status === "payment_rejected" && order.claim?.reason && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Reason from the store: <b className="break-words">{order.claim.reason}</b></p>}
      </div>
      {open && (
        <ol className="grid grid-cols-5 gap-1 text-center text-[11px]" aria-label="Progress of your order">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={i < step ? "font-semibold text-emerald-800" : "text-slate-600"}>
              <span aria-hidden="true" className={"mb-1 block h-1.5 rounded-full " + (i < step ? "bg-emerald-700" : i === step ? "bg-amber-500" : "bg-slate-200")} />
              {s}{i < step && <span className="sr-only"> done</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// Ordered without paying first: the customer talks to the store, and the store marks the order paid.
function Agree({ order }) {
  const text = ["Hello, I would like to confirm order #" + order.order_no, ...order.items.map((i) => i.quantity + " x " + i.name), "Total: " + money(order.total)].join("\n");
  const link = waLink(order.whatsapp, text);
  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 text-center shadow-sm">
      <h2 className="text-lg font-bold">One more step: talk to the store</h2>
      <p className="text-sm text-slate-600">Your order is <b>not confirmed yet</b>. Agree on payment and delivery with the store. This page updates by itself when they confirm.</p>
      {order.hold_until && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Your items are kept for you until <b>{new Date(order.hold_until).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</b>.</p>}
      {link ? (
        <a href={link} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0f7a43] px-6 py-3 font-semibold text-white">
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> Send the order on WhatsApp
        </a>
      ) : <p className="text-sm">Please call the store to confirm.</p>}
    </section>
  );
}
