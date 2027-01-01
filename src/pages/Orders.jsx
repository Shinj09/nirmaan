import { AnimatePresence, motion } from "motion/react";
import { Plus, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { EASE_OUT } from "../lib/motion.js";
import { Enter } from "../components/ui/motion.jsx";
import Tabs from "../components/ui/Tabs.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { PageSkeleton } from "../components/ui/Skeleton.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { unlessSame } from "../lib/same.js";
import { useShell, useShown, useWhileShown } from "../contexts/ShellContext.js";
import { supabase } from "../lib/supabase.js";
import AlertsCard from "../components/app/AlertsCard.jsx";
import Tables from "../components/orders/Tables.jsx";
import OrderEditor from "../components/orders/OrderEditor.jsx";
import { ORDER_STATUS, PAYMENT_STATUS, amountDue, isWaitingForCheck, money, needsYou, newsText, orderPath, waLink } from "../lib/payments.js";
import { usePaymentRights } from "../lib/usePaymentRights.js";
import { Badge } from "../components/ui/Card.jsx";
import { PaymentHistory, ReceiveDialog, RefundDialog, refundable } from "../components/orders/PaymentDialogs.jsx";
import { hasModule } from "../platform/registry.js";
import { canReopen, whyKept } from "../lib/orders.js";

const main = "inline-flex min-h-11 items-center justify-center rounded-full bg-forest-900 px-5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50";
const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-medium ring-1 ring-sage-300 hover:bg-sage-100 disabled:opacity-50";
const GREY = "text-slate-600 hover:text-slate-900";
const small = `inline-flex min-h-11 items-center rounded-full px-3 font-medium ${GREY} hover:bg-sage-100 disabled:opacity-50`;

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
  const whileShown = useWhileShown();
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
  const hasTables = hasModule(business, "commerce.tables");
  const ordersOn = hasModule(business, "commerce.orders");
  const atTables = hasTables && (wanted === "tables" || !ordersOn);
  const filter = atTables ? "tables" : ["unpaid", "done", "all"].includes(wanted) ? wanted : "active";
  const setFilter = (id) => setParams(id === "active" ? {} : { tab: id }, { replace: true });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [soundOn, setSoundOn] = useState(false);
  const [turns, setTurns] = useState(0); // the refresh arrow goes round once per tap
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
    const stop = whileShown(() => loadOrders(business.id), POLL_MS);
    return () => {
      stop();
      clearTimeout(alertTimer.current);
    };
  }, [business, loadOrders, whileShown]);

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

  if (loading) return <PageSkeleton />;

  const tables = atTables && (
    <Tables business={business} isAdmin={isAdmin} table={Number(params.get("table")) || 0}
      onTable={(n) => setParams(n ? { tab: "tables", table: String(n) } : { tab: "tables" }, { replace: !n })} />
  );
  if (business && !ordersOn) {
    if (tables) return <main className="min-h-screen bg-slate-50 px-4 py-5 sm:p-6"><div className="mx-auto max-w-2xl space-y-6"><PageHeader title="Tables" />{tables}</div></main>;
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

  function refresh() {
    setTurns((n) => n + 1);
    loadOrders(business.id);
  }

  /** @type {[string, string][]} */
  const tabs = [
    ["active", "Active"],
    ["unpaid", "Waiting" + (unpaid.length ? " (" + unpaid.length + ")" : "")],
    ["done", "Completed"],
    ["all", "All"],
  ];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-5 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {alertCount > 0 && (
          <div role="alert" className="rounded-xl bg-amber-500 text-white px-4 py-3 font-semibold shadow">
            {alertCount === 1 ? "An order needs you!" : alertCount + " orders need you!"}
          </div>
        )}

        <PageHeader title="Orders" badge={newCount > 0 && <Badge tone="warn">{newCount} to answer</Badge>}
          text={"New orders appear here by themselves. " + (soundOn ? "The sound works while this page is open and the screen is awake." : "Turn on the sound to hear them.")}>
          <button type="button" aria-pressed={soundOn} onClick={toggleSound} className={quiet + (soundOn ? " !bg-emerald-700 !text-white !ring-emerald-700" : "")}>
            {soundOn ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />} {soundOn ? "Sound on" : "Turn on sound"}
          </button>
          <button type="button" onClick={refresh} aria-label="Refresh" title="Refresh" className={quiet + " !px-3"}>
            <motion.span animate={{ rotate: turns * 360 }} transition={{ duration: 0.6, ease: EASE_OUT }}><RefreshCw className="h-4 w-4" aria-hidden="true" /></motion.span>
          </button>
        </PageHeader>
        {!atTables && <AlertsCard businessId={business.id} />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs label="Show" items={tabs} value={filter} onChange={setFilter} />
          {hasTables && <button type="button" aria-pressed={atTables} onClick={() => setFilter("tables")} className={atTables ? main + " gap-2" : quiet}>Tables <Plus className="h-4 w-4" aria-hidden="true" /></button>}
        </div>
        {tables}

        {filter === "unpaid" && (
          <p className="text-sm text-slate-600">
            Not confirmed. Do not prepare these orders until the payment is in your account, or until you agreed on WhatsApp. Then write the payment down. They close by themselves after 48 hours, or after 2 hours when they keep counted sizes.
          </p>
        )}
        {message && <p className="text-sm text-red-600">{message}</p>}
        {!atTables && visible.length === 0 && !message && (
          <p className="text-sm text-slate-600">
            {filter === "active" && unpaid.length > 0
              ? <>No confirmed orders. <button type="button" onClick={() => setFilter("unpaid")} className="min-h-11 font-semibold underline">{unpaid.length} waiting to be agreed or paid</button></>
              : "No orders here yet."}
          </p>
        )}

        {!atTables && visible.map((o, i) => (
          <Enter as="section" i={i} key={o.id} className="lazy-draw space-y-4 rounded-2xl border border-sage-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold tabular-nums">Order #{o.order_no}</p>
                <p className="text-xs text-slate-500">{new Date(o.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}</p>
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

            <ul className="space-y-1.5 border-t border-sage-200 pt-4 text-sm tabular-nums">
              {o.order_items.map((it) => (
                <li key={it.id} className="flex justify-between">
                  <span>{it.quantity} x {it.name}</span>
                  <span>{money(it.line_total)}</span>
                </li>
              ))}
              <li className="flex justify-between border-t border-sage-200 pt-3 font-bold">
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
                  <button disabled={busyId === o.id} onClick={() => confirmOrder(o)} className={main}>
                    Confirm order
                  </button>
                )}
                {canCheck && !isWaitingForCheck(o) && amountDue(o) > 0 && (
                  <button disabled={busyId === o.id} onClick={() => setDialog({ kind: "receive", order: o })} className={main}>
                    Payment received
                  </button>
                )}
                <button disabled={busyId === o.id} onClick={() => setStatus(o, "cancelled")} className={quiet + " text-red-600"}>
                  Cancel
                </button>
              </div>
            )}

            {NEXT[o.status] && (
              <div className="flex gap-3">
                <button
                  disabled={busyId === o.id}
                  onClick={() => setStatus(o, NEXT[o.status])}
                  className={main}
                >
                  {NEXT_LABEL[o.status]}
                </button>
                <button
                  disabled={busyId === o.id}
                  onClick={() => setStatus(o, "cancelled")}
                  className={quiet + " text-red-600"}
                >
                  Cancel
                </button>
              </div>
            )}

            {editingId === o.id ? (
              <OrderEditor order={o} onClose={() => setEditingId(null)} onSaved={() => { setEditingId(null); loadOrders(business.id); }} />
            ) : (
              <div className="-mx-2 flex flex-wrap border-t border-sage-200 pt-2 text-sm">
                {isAdmin && o.status !== "cancelled" && <button onClick={() => setEditingId(o.id)} className={small}>Edit</button>}
                {o.status === "delivered" && <button disabled={busyId === o.id} onClick={() => setStatus(o, "cancelled")} className={small}>Cancel</button>}
                {canCheck && ["new", "confirmed", "preparing", "ready", "delivered"].includes(o.status) && o.payment_method !== "cod" && amountDue(o) > 0 && !isWaitingForCheck(o) && <button onClick={() => setDialog({ kind: "receive", order: o })} className={small}>Rest received</button>}
                {isAdmin && refundable(o) > 0 && !isWaitingForCheck(o) && <button onClick={() => setDialog({ kind: "refund", order: o })} className={small}>Refund</button>}
                {canCheck && o.payment_method !== "cod" && <button aria-expanded={historyId === o.id} onClick={() => setHistoryId((h) => (h === o.id ? "" : o.id))} className={small}>Payment history</button>}
                {newsLink(o) && <a href={newsLink(o)} target="_blank" rel="noopener noreferrer" className={small}>Tell the customer</a>}
                {canReopen(o, canCheck === true) && <button disabled={busyId === o.id} onClick={() => setStatus(o, "confirmed")} className={small}>Open again</button>}
                {isAdmin && <button disabled={busyId === o.id} onClick={() => remove(o)} className={small.replace(GREY, "text-red-600")}>Delete</button>}
              </div>
            )}
            {historyId === o.id && <PaymentHistory orderId={o.id} />}
          </Enter>
        ))}
        <AnimatePresence>
        {dialog?.kind === "receive" && <ReceiveDialog key="receive" order={dialog.order} onClose={() => setDialog(null)} onDone={settled} />}
        {dialog?.kind === "refund" && <RefundDialog key="refund" order={dialog.order} onClose={() => setDialog(null)} onDone={settled} />}
        </AnimatePresence>
      </div>
    </main>
  );
}