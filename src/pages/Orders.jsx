import { useCallback, useEffect, useState } from "react";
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

export default function Orders() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadOrders = useCallback(async (businessId) => {
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) setMessage("Error: " + error.message);
    else {
      setOrders(data);
      setMessage("");
    }
  }, []);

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

  // Check for new orders every 30 seconds.
  useEffect(() => {
    if (!business) return;
    const timer = setInterval(() => loadOrders(business.id), 30000);
    return () => clearInterval(timer);
  }, [business, loadOrders]);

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

  const newCount = orders.filter((o) => o.status === "new").length;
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
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">
            Orders {newCount > 0 && <span className="text-sm bg-amber-500 text-white rounded-full px-2 py-0.5 align-middle">{newCount} new</span>}
          </h1>
          <div className="flex gap-4 text-sm">
            <button onClick={() => loadOrders(business.id)} className="underline">Refresh</button>
            <Link to="/dashboard" className="underline">&larr; Dashboard</Link>
          </div>
        </header>
        <p className="text-sm text-slate-600">{business.name}. This page checks for new orders every 30 seconds.</p>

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