import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";

const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const STATUS_LABEL = {
  new: "New",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
const STATUS_STYLE = {
  new: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-purple-100 text-purple-800",
  ready: "bg-teal-100 text-teal-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-slate-200 text-slate-600",
};
const NEXT = { new: "confirmed", confirmed: "preparing", preparing: "ready", ready: "delivered" };
const NEXT_LABEL = {
  new: "Confirm order",
  confirmed: "Start preparing",
  preparing: "Mark ready",
  ready: "Mark delivered",
};
const ACTIVE = ["new", "confirmed", "preparing", "ready"];
const POLL_MS = 15000;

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
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("active");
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
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    // The first load only remembers what already exists. Later loads alert on orders we have not seen.
    if (ready.current) {
      const fresh = data.filter((o) => o.status === "new" && !knownIds.current.has(o.id));
      if (fresh.length > 0) notifyNewOrders(fresh.length);
    }
    knownIds.current = new Set(data.map((o) => o.id));
    ready.current = true;
    setOrders(data);
    setMessage("");
  }, [notifyNewOrders]);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("memberships")
        .select("businesses(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (error) {
        setMessage("Error: " + error.message);
      } else if (data.length > 0 && data[0].businesses) {
        setBusiness(data[0].businesses);
        await loadOrders(data[0].businesses.id);
      }
      setLoading(false);
    }
    load();
  }, [user.id, loadOrders]);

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

  const newCount = orders.filter((o) => o.status === "new").length;

  // Show the number of new orders in the browser tab title.
  useEffect(() => {
    document.title = (newCount > 0 ? "(" + newCount + ") " : "") + "Orders | NIRMAAN";
    return () => {
      document.title = "NIRMAAN";
    };
  }, [newCount]);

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

  async function setStatus(order, status) {
    if (status === "cancelled" && !window.confirm("Cancel order #" + order.order_no + "?")) return;
    setBusyId(order.id);
    const { error } = await supabase
      .from("orders")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", order.id);
    setBusyId(null);
    if (error) return setMessage("Error: " + error.message);
    await loadOrders(business.id);
  }

  if (loading) return <p className="p-6">Loading...</p>;

  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  const visible = orders.filter((o) => {
    if (filter === "active") return ACTIVE.includes(o.status);
    if (filter === "done") return !ACTIVE.includes(o.status);
    return true;
  });

  const tabs = [
    ["active", "Active"],
    ["done", "Completed"],
    ["all", "All"],
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {alertCount > 0 && (
          <div role="alert" className="rounded-xl bg-amber-500 text-white px-4 py-3 font-semibold shadow">
            {alertCount === 1 ? "New order received!" : alertCount + " new orders received!"}
          </div>
        )}

        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">
            Orders {newCount > 0 && <span className="text-sm bg-amber-500 text-white rounded-full px-2 py-0.5 align-middle">{newCount} new</span>}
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
          Keep this page open with the screen awake. Phones can pause pages in the background, so the WhatsApp message
          from the customer is still your most reliable alert.
        </p>

        <div className="flex gap-2">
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

        {message && <p className="text-sm text-red-600">{message}</p>}
        {visible.length === 0 && !message && (
          <p className="text-sm text-slate-600">No orders here yet.</p>
        )}

        {visible.map((o) => (
          <section key={o.id} className="bg-white border rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">Order #{o.order_no}</p>
                <p className="text-xs text-slate-500">{new Date(o.created_at).toLocaleString()}</p>
              </div>
              <span className={"text-xs font-medium rounded-full px-3 py-1 " + STATUS_STYLE[o.status]}>
                {STATUS_LABEL[o.status]}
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
                <span>Total (cash on delivery)</span>
                <span>{money(o.total)}</span>
              </li>
            </ul>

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
          </section>
        ))}
      </div>
    </main>
  );
}