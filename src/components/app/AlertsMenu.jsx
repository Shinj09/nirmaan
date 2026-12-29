import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Bell, CalendarClock, Inbox, ShoppingBag } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { timeAgo } from "../../lib/search.js";
import { NEEDS_YOU_QUERY, isWaitingForCheck } from "../../lib/payments.js";
import { hasModule } from "../../platform/registry.js";
import { clock, nepalDay, nepalTime, shortDay } from "../../lib/booking.js";

const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const KIND = { admission: "Admission enquiry", appointment: "Appointment request", enquiry: "Enquiry" };

/**
 * The bell: the newest orders, enquiries and salon booking requests that nobody has handled yet (status "new"), read from the
 * database when it opens. The number is the same one as on the sidebar. Opening it changes nothing;
 * an order stops being new when someone updates it on the Orders page.
 */
export default function AlertsMenu({ business, ordering, canCheck = false, count, tone = "dark", className = "" }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(/** @type {any[] | null} */ (null));
  const [failed, setFailed] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 12 });
  const panelId = useId();
  const wrap = useRef(null);
  const panel = useRef(null);
  const location = useLocation();
  const salon = hasModule(business, "service.bookings");

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onDown = (e) => !wrap.current?.contains(e.target) && !panel.current?.contains(e.target) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !business) return;
    let cancelled = false;
    setFailed(false);
    (async () => {
      const [orders, enquiries, bookings] = await Promise.all([
        ordering
          ? supabase.from("orders").select("id, order_no, customer_name, total, status, payment_status, created_at")
              .eq("business_id", business.id).or(NEEDS_YOU_QUERY + (canCheck ? ",payment_status.in.(payment_submitted,verification_pending)" : "")).order("created_at", { ascending: false }).limit(5)
          : Promise.resolve({ data: [], error: null }),
        supabase.from("enquiries").select("id, kind, name, subject, created_at")
          .eq("business_id", business.id).eq("status", "new").order("created_at", { ascending: false }).limit(5),
        salon
          ? supabase.from("bookings").select("id, customer_name, service_name, starts_at, created_at")
              .eq("business_id", business.id).eq("status", "new").order("created_at", { ascending: false }).limit(5)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (cancelled) return;
      if (orders.error) setFailed(true);
      const list = [
        ...(orders.data ?? []).map((o) => ({
          id: "o" + o.id, to: isWaitingForCheck(o) && canCheck ? "/payments" : o.status === "awaiting_payment" ? "/orders?tab=unpaid" : "/orders", icon: ShoppingBag, at: o.created_at,
          title: (isWaitingForCheck(o) && canCheck ? "Check payment for order #" : o.status === "awaiting_payment" ? "Agree on order #" : "New order #") + o.order_no, detail: o.customer_name + " · " + money(o.total),
        })),
        // Missing enquiries table (older database): show orders only.
        ...(enquiries.error ? [] : enquiries.data ?? []).map((q) => ({
          id: "q" + q.id, to: "/enquiries", icon: Inbox, at: q.created_at,
          title: KIND[q.kind] ?? "Enquiry", detail: q.name + (q.subject ? " · " + q.subject : ""),
        })),
        ...(bookings.error ? [] : bookings.data ?? []).map((b) => ({
          id: "b" + b.id, to: "/bookings", icon: CalendarClock, at: b.created_at,
          title: "Booking request", detail: `${b.customer_name} · ${b.service_name}, ${shortDay(nepalDay(b.starts_at))} ${clock(nepalTime(b.starts_at))}`,
        })),
      ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8);
      setItems(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, business, ordering, salon, canCheck]);

  const label = count > 0 ? `Alerts, ${count} new` : "Alerts";
  const buttonTone = tone === "dark" ? "text-white hover:bg-forest-800" : "text-slate-600 hover:bg-sage-100";

  return (
    <div ref={wrap} className={"relative " + className}>
      <button
        type="button"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPos({ top: r.bottom + 8, right: Math.max(12, window.innerWidth - r.right) });
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        title="Alerts"
        className={"relative grid h-11 w-11 place-items-center rounded-xl transition-colors " + buttonTone}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute right-1 top-1 min-w-5 rounded-full bg-red-500 px-1 text-center text-[11px] font-semibold leading-5 text-white" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {/* Drawn at the page level, not inside the bar: the phone bar always uses light colours,
          and the panel must follow light or dark mode like the rest of the page. */}
      {createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            id={panelId}
            role="region"
            aria-label="Alerts"
            style={{ top: pos.top, right: pos.right }}
            className="surface-solid fixed z-50 w-[min(24rem,calc(100vw-1.5rem))] rounded-2xl border border-sage-200 bg-white text-slate-900 shadow-2xl"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: "tween", duration: 0.15 }}
          >
            <div className="flex items-center justify-between border-b border-sage-200 px-4 py-3">
              <h2 className="text-sm font-semibold">Waiting for you</h2>
              {count > 0 && <span className="text-xs text-slate-500">{count} new</span>}
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              {items === null && <p className="px-3 py-6 text-center text-sm text-slate-500">Loading…</p>}
              {items !== null && failed && <p className="px-3 py-6 text-center text-sm text-red-600">Could not load alerts. Check your connection.</p>}
              {items !== null && !failed && items.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-slate-500">All caught up. New {salon ? "bookings, " : ""}{ordering ? "orders and " : ""}enquiries will show here.</p>
              )}
              {items?.length > 0 && (
                <ul>
                  {items.map((it) => {
                    const Icon = it.icon;
                    return (
                      <li key={it.id}>
                        <Link to={it.to} onClick={() => setOpen(false)} className="flex min-h-11 items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-sage-100">
                          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-800">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{it.title}</span>
                            <span className="block truncate text-xs text-slate-600">{it.detail}</span>
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">{timeAgo(it.at)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex gap-2 border-t border-sage-200 p-2">
              {salon && <Link to="/bookings" className="flex min-h-11 flex-1 items-center justify-center rounded-xl text-sm font-medium text-slate-700 hover:bg-sage-100">All bookings</Link>}
              {ordering && <Link to="/orders" className="flex min-h-11 flex-1 items-center justify-center rounded-xl text-sm font-medium text-slate-700 hover:bg-sage-100">All orders</Link>}
              <Link to="/enquiries" className="flex min-h-11 flex-1 items-center justify-center rounded-xl text-sm font-medium text-slate-700 hover:bg-sage-100">All enquiries</Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>,
      wrap.current?.closest(".app-shell") ?? document.body,
      )}
    </div>
  );
}
