import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { unlessSame } from "../lib/same.js";
import { useShell, useShown } from "../contexts/ShellContext.js";
import { supabase } from "../lib/supabase.js";
import AlertsCard from "../components/app/AlertsCard.jsx";
import OrderEditor from "../components/orders/OrderEditor.jsx";
import { ORDER_STATUS, PAYMENT_STATUS, amountDue, isWaitingForCheck, money, needsYou, newsText, orderPath, waLink } from "../lib/payments.js";
import { usePaymentRights } from "../lib/usePaymentRights.js";
import { Badge } from "../components/ui/Card.jsx";
import { PaymentHistory, ReceiveDialog, RefundDialog, refundable } from "../components/orders/PaymentDialogs.jsx";
import { hasModule } from "../platform/registry.js";
import { canReopen, whyKept } from "../lib/orders.js";

const NEXT = { new: "confirmed", confirmed: "preparing", preparing: "ready", ready: "delivered" };
const NEXT_LABEL = {
  new: "Confirm order",
  confirmed: "Start preparing",
  preparing: "Mark ready",
  ready: "Mark delivered",
};
const ACTIVE = ["payment_check", "new", "confirmed", "preparing", "ready"];
const POLL_MS = 15000;

/** What was already announced: the order, and each payment the customer sent for it. */
const alertKey = (o) => o.id + (isWaitingForCheck(o) ? o.payment_sent_at : "");

// Three short tones. Browsers only allow sound after the owner has clicked something on the page.
function playBeep(ctx) {
  const now = ctx.currentTime;
  [0, 0.25, 0.5].forEach((offset, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = i === 2 ? 1046 : 880;
    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.3, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.22);
  });
}

export default function Orders() {
  const { business, role, ready: shellReady } = useShell();
  const shown = useShown();
  const isAdmin = role === "owner" || role === "admin";
  const canCheck = usePaymentRights(business, role);
  const [editingId, setEditingId] = useState(null);
  const [dialog, setDialog] = useState(/** @type {{ kind: string, order: any } | null} */ (null));
  const [historyId, setHistoryId] = useState("");
  const [orders, setOrders] = useState([]);
  const [unpaid, setUnpaid] = useState([]);
  // The list is part of the address, so a link from the bell always opens the right one.
  const [params, setParams] = useSearchParams();
  const wanted = params.get("tab") ?? "";
  const filter = ["unpaid", "done", "all"].includes(wanted) ? wanted : "active";
  const setFilter = (id) => setParams(id === "active" ? {} : { tab: id }, { replace: true });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [soundOn, setSoundOn] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const soundRef = useRef(false);
  const audioRef = useRef(null);
  const knownIds = useRef(new Set());
  const ready = useRef(false);
  const alertTimer = useRef(null);

  const notifyNewOrders = useCallback((count) => {
    setAlertCount(count);
    clearTimeout(alertTimer.current);
    alertTimer.current = setTimeout(() => setAlertCount(0), 10000);
    if (soundRef.current && audioRef.current) {
      try {
        playBeep(audioRef.current);
      } catch {
        /* sound is a bonus, never break the page */
      }
    }
  }, []);

  const loadOrders = useCallback(async (businessId) => {
    const list = () => supabase.from("orders").select("*, order_items(*)").eq("business_id", businessId).order("created_at", { ascending: false });
    // Unpaid orders are read apart, so a pile of them can never push real orders off the page.
    const [{ data, error }, waiting] = await Promise.all([
      list().neq("status", "awaiting_payment").limit(100),
      list().eq("status", "awaiting_payment").limit(50),
    ]);
    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    const all = [...data, ...(waiting.data ?? [])];
    // The first load only remembers what already exists. Later loads alert on orders we have not seen.
    if (ready.current) {
      const fresh = all.filter((o) => needsYou(o) && !knownIds.current.has(alertKey(o)));
      if (fresh.length > 0) notifyNewOrders(fresh.length);
    }
    for (const o of all) knownIds.current.add(alertKey(o));
    ready.current = true;
    setOrders(unlessSame(data));
    if (waiting.data) setUnpaid(unlessSame(waiting.data));
    setMessage("");
  }, [notifyNewOrders]);

  const businessId = business?.id;
  useEffect(() => {
    if (!shellReady) return;
    if (!businessId) return setLoading(false);
    loadOrders(businessId).then(() => setLoading(false));
  }, [shellReady, businessId, loadOrders]);

  // Check for new orders every 15 seconds, and straight away when the owner returns to this tab.
  useEffect(() => {
    if (!business) return;
    const timer = setInterval(() => loadOrders(business.id), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") loadOrders(business.id);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(alertTimer.current);
    };
  }, [business, loadOrders]);

  const newCount = [...orders, ...unpaid].filter(needsYou).length;

  // Show the number of new orders in the browser tab title.
  useEffect(() => {
    if (!shown) return;
    document.title = (newCount > 0 ? "(" + newCount + ") " : "") + "Orders | NIRMAAN";
    return () => {
      document.title = "NIRMAAN";
    };
  }, [newCount, shown]);

  function toggleSound() {
    if (soundOn) {
      soundRef.current = false;
      setSoundOn(false);
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return setMessage("Error: this browser cannot play sound alerts.");
      if (!audioRef.current) audioRef.current = new Ctx();
      audioRef.current.resume();
      playBeep(audioRef.current); // a test sound, so the owner knows it works
      soundRef.current = true;
      setSoundOn(true);
    } catch {
      setMessage("Error: could not turn on sound.");
    }
  }

  // Part of the money is in, or there is nothing to pay: the team may go on with the order.
  async function confirmOrder(order) {
    setBusyId(order.id);
    const { error } = await supabase.rpc("confirm_order", { p_order: order.id });
    setBusyId(null);
    if (error) return setMessage("Error: " + error.message);
    await loadOrders(business.id);
  }

  async function setStatus(order, status) {
    if (status === "cancelled" && !window.confirm("Cancel order #" + order.order_no + "?" + (order.payment_method !== "cod" ? " If the customer paid, send the money back yourself and write it down as a refund." : ""))) return;
    setBusyId(order.id);
    const { error } = await supabase
      .from("orders")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", order.id);
    setBusyId(null);
    if (error) return setMessage("Error: " + error.message);
    await loadOrders(business.id);
  }

  async function remove(order) {
    const kept = whyKept(order);
    if (kept) return window.alert(kept);
    if (!window.confirm("Delete order #" + order.order_no + " of " + order.customer_name + " for good? Use this for fake orders and mistakes. It cannot be undone.")) return;
    setBusyId(order.id);
    const { error } = await supabase.rpc("delete_order", { p_order: order.id });
    setBusyId(null);
    if (error) return setMessage("Error: " + (error.code === "PGRST202" ? "Deleting orders is not on the server yet." : error.message));
    await loadOrders(business.id);
  }

  if (loading) return <p className="p-6">Loading...</p>;

  if (business && !hasModule(business, "commerce.orders")) {
    return <p className="p-6 text-sm text-slate-600">Online orders are not switched on for this business. The owner can change this in Settings, under &quot;What you use&quot;.</p>;
  }
  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  const visible = filter === "unpaid" ? unpaid : orders.filter((o) => {
    if (filter === "active") return ACTIVE.includes(o.status);
    if (filter === "done") return !ACTIVE.includes(o.status);
    return true;
  });

  function settled() {
    setDialog(null);
    setHistoryId("");
    loadOrders(business.id);
  }
  // One tap: WhatsApp opens with the news of the order and the link to its page. Nothing is sent by itself.
  const newsLink = (o) => o.track_token && waLink(o.customer_phone, newsText(o, business.name, window.location.origin + orderPath(business.slug, o.track_token)));

  const tabs = [
    ["active", "Active"],
    ["unpaid", "Waiting" + (unpaid.length ? " (" + unpaid.length + ")" : "")],
    ["done", "Completed"],
    ["all", "All"],
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {alertCount > 0 && (
          <div role="alert" className="rounded-xl bg-amber-500 text-white px-4 py-3 font-semibold shadow">
            {alertCount === 1 ? "An order needs you!" : alertCount + " orders need you!"}
          </div>
        )}

        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">
            Orders {newCount > 0 && <span className="text-sm bg-amber-500 text-white rounded-full px-2 py-0.5 align-middle">{newCount} to answer</span>}
          </h1>
          <div className="flex gap-4 text-sm">
            <button onClick={() => loadOrders(business.id)} className="underline">Refresh</button>
            <Link to="/dashboard" className="underline">&larr; Dashboard</Link>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            onClick={toggleSound}
            className={"rounded-md px-3 py-1.5 border " + (soundOn ? "bg-green-700 text-white border-green-700" : "bg-white")}
          >
            {soundOn ? "Sound alerts: ON" : "Turn on sound alerts"}
          </button>
          <p className="text-slate-600">
            {business.name}. Checks for new orders every 15 seconds while this page is open.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          Sound alerts need this page open with the screen awake. Alerts on this device also work when NIRMAAN is closed.
        </p>
        <AlertsCard businessId={business.id} />

        <div className="flex flex-wrap gap-2">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={"px-3 py-1 rounded-md text-sm border " + (filter === key ? "bg-slate-900 text-white" : "bg-white")}
            >
              {label}
            </button>
          ))}
        </div>

        {filter === "unpaid" && (
          <p className="text-sm text-slate-600">
            Not confirmed. Do not prepare these orders until the payment is in your account, or until you agreed on WhatsApp. Then write the payment down. They close by themselves after 48 hours, or after 2 hours when they keep counted sizes.
          </p>
        )}
        {message && <p className="text-sm text-red-600">{message}</p>}
        {visible.length === 0 && !message && (
          <p className="text-sm text-slate-600">
            {filter === "active" && unpaid.length > 0
              ? <>No confirmed orders. <button type="button" onClick={() => setFilter("unpaid")} className="min-h-11 font-semibold underline">{unpaid.length} waiting to be agreed or paid</button></>
              : "No orders here yet."}
          </p>
        )}

        {visible.map((o) => (
          <section key={o.id} className="lazy-draw bg-white border rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">Order #{o.order_no}</p>
                <p className="text-xs text-slate-500">{new Date(o.created_at).toLocaleString()}</p>
              </div>
              <span className={"text-xs font-medium rounded-full px-3 py-1 " + ORDER_STATUS[o.status]?.style}>
                {ORDER_STATUS[o.status]?.name ?? o.status}
              </span>
            </div>

            <div className="text-sm space-y-1">
              <p><b>{o.customer_name}</b> &middot;{" "}
                <a className="underline" href={"tel:" + o.customer_phone.replace(/[^0-9+]/g, "")}>{o.customer_phone}</a>
              </p>
              <p className="text-slate-700">{o.delivery_address}</p>
              {o.note && <p className="text-slate-600 italic">Note: {o.note}</p>}
            </div>

            <ul className="text-sm border-t pt-3 space-y-1">
              {o.order_items.map((it) => (
                <li key={it.id} className="flex justify-between">
                  <span>{it.quantity} x {it.name}</span>
                  <span>{money(it.line_total)}</span>
                </li>
              ))}
              <li className="flex justify-between font-bold border-t pt-2">
                <span>Total ({o.payment_method === "cod" ? "cash on delivery" : o.payment_method === "qr" ? "pay first" : "WhatsApp"}) {o.payment_method !== "cod" && <Badge tone={PAYMENT_STATUS[o.payment_status]?.tone}>{PAYMENT_STATUS[o.payment_status]?.name}</Badge>}</span>
                <span>{money(o.total)}</span>
              </li>
              {Number(o.paid_amount) > 0 && (Number(o.paid_amount) < Number(o.total) || Number(o.refunded_amount) > 0) && (
                <li className="text-slate-700">{money(o.paid_amount)} paid{Number(o.refunded_amount) > 0 && ", " + money(o.refunded_amount) + " given back"}{o.status !== "cancelled" && amountDue(o) > 0 && ", " + money(amountDue(o)) + " still to pay"}</li>
              )}
            </ul>

            {o.payment_ref && <p className="text-sm">Transaction number: <b className="break-all">{o.payment_ref}</b></p>}
            {isWaitingForCheck(o) && (
              <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-800">
                The customer sent a payment. {canCheck ? <Link to="/payments" className="inline-flex min-h-11 items-center font-semibold underline">Check it in Payments</Link> : "The owner or an admin has to check it."}
              </p>
            )}
            {(o.status === "payment_check" || o.status === "awaiting_payment") && (
              <div className="flex flex-wrap gap-3">
                {canCheck && o.status === "awaiting_payment" && !isWaitingForCheck(o) && o.payment_status !== "refunded" && (refundable(o) > 0 || amountDue(o) === 0) && (
                  <button disabled={busyId === o.id} onClick={() => confirmOrder(o)} className="min-h-11 rounded-md bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">
                    Confirm order
                  </button>
                )}
                {canCheck && !isWaitingForCheck(o) && amountDue(o) > 0 && (
                  <button disabled={busyId === o.id} onClick={() => setDialog({ kind: "receive", order: o })} className="min-h-11 rounded-md bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">
                    Payment received
                  </button>
                )}
                <button disabled={busyId === o.id} onClick={() => setStatus(o, "cancelled")} className="min-h-11 rounded-md border px-4 py-2 text-sm text-red-600 disabled:opacity-50">
                  Cancel
                </button>
              </div>
            )}

            {NEXT[o.status] && (
              <div className="flex gap-3">
                <button
                  disabled={busyId === o.id}
                  onClick={() => setStatus(o, NEXT[o.status])}
                  className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm disabled:opacity-50"
                >
                  {NEXT_LABEL[o.status]}
                </button>
                <button
                  disabled={busyId === o.id}
                  onClick={() => setStatus(o, "cancelled")}
                  className="border rounded-md px-4 py-2 text-sm text-red-600 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            )}

            {editingId === o.id ? (
              <OrderEditor order={o} onClose={() => setEditingId(null)} onSaved={() => { setEditingId(null); loadOrders(business.id); }} />
            ) : (
              <div className="flex flex-wrap gap-x-5 border-t pt-1 text-sm">
                {isAdmin && o.status !== "cancelled" && <button onClick={() => setEditingId(o.id)} className="min-h-11 underline">Edit</button>}
                {o.status === "delivered" && <button disabled={busyId === o.id} onClick={() => setStatus(o, "cancelled")} className="min-h-11 underline disabled:opacity-50">Cancel</button>}
                {canCheck && ["new", "confirmed", "preparing", "ready", "delivered"].includes(o.status) && o.payment_method !== "cod" && amountDue(o) > 0 && !isWaitingForCheck(o) && <button onClick={() => setDialog({ kind: "receive", order: o })} className="min-h-11 underline">Rest received</button>}
                {isAdmin && refundable(o) > 0 && !isWaitingForCheck(o) && <button onClick={() => setDialog({ kind: "refund", order: o })} className="min-h-11 underline">Refund</button>}
                {canCheck && o.payment_method !== "cod" && <button aria-expanded={historyId === o.id} onClick={() => setHistoryId((h) => (h === o.id ? "" : o.id))} className="min-h-11 underline">Payment history</button>}
                {newsLink(o) && <a href={newsLink(o)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">Tell the customer</a>}
                {canReopen(o, canCheck === true) && <button disabled={busyId === o.id} onClick={() => setStatus(o, "confirmed")} className="min-h-11 underline disabled:opacity-50">Open again</button>}
                {isAdmin && <button disabled={busyId === o.id} onClick={() => remove(o)} className="min-h-11 text-red-600 underline disabled:opacity-50">Delete</button>}
              </div>
            )}
            {historyId === o.id && <PaymentHistory orderId={o.id} />}
          </section>
        ))}
        {dialog?.kind === "receive" && <ReceiveDialog order={dialog.order} onClose={() => setDialog(null)} onDone={settled} />}
        {dialog?.kind === "refund" && <RefundDialog order={dialog.order} onClose={() => setDialog(null)} onDone={settled} />}
      </div>
    </main>
  );
}