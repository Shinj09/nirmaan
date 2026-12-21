import { BUSINESS_TYPES } from "../templates/industries.js";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useOutletContext } from "react-router-dom";
import { cleanCode } from "../lib/team.js";
import { motion } from "motion/react";
import {
  ShoppingBag, Banknote, BellRing, UtensilsCrossed, Check, ArrowUpRight,
  Palette, Sparkles, QrCode, Plus, ExternalLink,
} from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { Stagger, Item, HoverCard, CountUp } from "../components/ui/motion.jsx";
import SchoolOverview from "../components/dashboard/SchoolOverview.jsx";
import { Card } from "../components/ui/Card.jsx";
import { isSchool } from "../lib/people.js";

const TYPES = BUSINESS_TYPES;

function makeSlug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "business";
  return base + "-" + Math.random().toString(36).slice(2, 6);
}

const STATUS_LABEL = { new: "New", confirmed: "Confirmed", preparing: "Preparing", ready: "Ready", delivered: "Delivered", cancelled: "Cancelled" };
const STATUS_STYLE = {
  new: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-purple-100 text-purple-800",
  ready: "bg-teal-100 text-teal-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-slate-200 text-slate-600",
};

const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const dayKey = (d) => d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function buildDays(orders) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    return { date: d, key: dayKey(d), count: 0, revenue: 0 };
  });
  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const day = days.find((x) => x.key === dayKey(new Date(o.created_at)));
    if (day) {
      day.count += 1;
      day.revenue += Number(o.total) || 0;
    }
  }
  return days;
}

function Kpi({ icon: Icon, tone, label, value, format, caption }) {
  return (
    <HoverCard className="h-full">
      <Card className="h-full">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <span className={"grid h-10 w-10 place-items-center rounded-xl " + tone}>
            <Icon className="h-5 w-5" />
          </span>
        </div>
        <p className="mt-4 text-3xl font-bold tracking-tight">
          <CountUp value={value} format={format} />
        </p>
        <p className="mt-1 text-xs text-slate-500">{caption}</p>
      </Card>
    </HoverCard>
  );
}

function CreateBusiness({ onCreated, userId }) {
  const [form, setForm] = useState({ name: "", business_type: "restaurant", description: "", location: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error: err } = await supabase
      .from("businesses")
      .insert({ ...form, owner_id: userId, slug: makeSlug(form.name) })
      .select()
      .single();
    setBusy(false);
    if (err) return setError("Error: " + err.message);
    onCreated();
  }

  const input = "w-full rounded-xl border border-sage-300 bg-cream px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";
  return (
    <div className="mx-auto max-w-xl space-y-4 p-6 pt-10">
      <Link to="/family" className="block rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm hover:bg-amber-100">
        <b>Parent or guardian?</b> If your child's school gave you a code, enter it here to see their attendance and marks.
      </Link>
      <Card>
        <h1 className="text-2xl font-bold">Welcome to NIRMAAN</h1>
        <p className="mt-1 text-sm text-slate-600">Tell us about your business. You can change all of this later.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Business name</span>
            <input className={input} placeholder="For example Himalayan Momo House" value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Business type</span>
            <select className={input} value={form.business_type} onChange={(e) => update("business_type", e.target.value)}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">About your business</span>
            <textarea className={input} rows={3} placeholder="What do you sell, and who do you serve?" value={form.description} onChange={(e) => update("description", e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Location</span>
            <input className={input} placeholder="Location (for example Butwal, Rupandehi)" value={form.location} onChange={(e) => update("location", e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Phone</span>
            <input className={input} placeholder="Phone (for example 98XXXXXXXX)" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <motion.button whileTap={{ scale: 0.98 }} disabled={busy} className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-forest-950 hover:bg-amber-400 disabled:opacity-50">
            {busy ? "Creating..." : "Create my business"}
          </motion.button>
        </form>
      </Card>
      <JoinWithCode />
    </div>
  );
}

// For someone who was told a code (by phone or SMS) instead of getting the link.
function JoinWithCode() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const code = cleanCode(text);
        if (!code) return setError("Codes have 10 letters and numbers, like ABCDE-FGHJK.");
        navigate("/join/" + code);
      }}
      className="mt-4 rounded-3xl border border-sage-200 bg-white/70 p-5"
    >
      <p className="text-sm font-semibold">Joining someone else's business?</p>
      <p className="mt-1 text-xs text-slate-600">Type the invite code the owner gave you.</p>
      <div className="mt-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
          placeholder="ABCDE-FGHJK"
          aria-label="Invite code"
          maxLength={14}
          className="min-w-0 flex-1 rounded-xl border border-sage-300 bg-cream px-4 py-2.5 font-mono text-sm uppercase outline-none focus:border-forest-700"
        />
        <button className="rounded-xl border border-sage-300 px-5 py-2.5 text-sm font-semibold hover:bg-sage-100">Join</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  );
}

// No business yet: a guardian goes to their family page; everyone else sets up a business.
function NoBusiness({ userId, onCreated }) {
  const [hasChildren, setHasChildren] = useState(/** @type {boolean | null} */ (null));
  useEffect(() => {
    supabase.rpc("my_children").then(({ data }) => setHasChildren((data?.length ?? 0) > 0));
  }, []);
  if (hasChildren === null) return <p className="p-6 text-slate-600">Loading...</p>;
  if (hasChildren) return <Navigate to="/family" replace />;
  return <CreateBusiness userId={userId} onCreated={onCreated} />;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { business, ready, refreshBusiness, newOrders, role } = useOutletContext();
  const school = isSchool(business?.business_type);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!business || school) return;
    let cancelled = false;
    async function load() {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - 6);
      const [ordersRes, productsRes, siteRes, totalRes] = await Promise.all([
        supabase
          .from("orders")
          .select("id, order_no, status, total, created_at, customer_name")
          .eq("business_id", business.id)
          .gte("created_at", since.toISOString())
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("business_id", business.id),
        supabase.from("websites").select("id, is_published").eq("business_id", business.id).maybeSingle(),
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("business_id", business.id),
      ]);
      if (cancelled) return;
      setStats({
        orders: ordersRes.data || [],
        menuCount: productsRes.count || 0,
        website: siteRes.data || null,
        totalOrders: totalRes.count || 0,
      });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [business, school]);

  if (!ready) return <p className="p-6 text-slate-600">Loading...</p>;
  if (!business) return <NoBusiness userId={user.id} onCreated={refreshBusiness} />;
  if (school) return <SchoolOverview business={business} role={role} />;
  if (!stats) return <p className="p-6 text-slate-600">Loading your numbers...</p>;

  const days = buildDays(stats.orders);
  const today = days[6];
  const yesterday = days[5];
  const max = Math.max(1, ...days.map((d) => d.count));
  const delta = yesterday.count > 0 ? Math.round(((today.count - yesterday.count) / yesterday.count) * 100) : null;
  const recent = stats.orders.slice(0, 5);

  const profileDone = [business.name, business.phone, business.location, business.description].every((v) => v && v.trim());
  const steps = [
    { done: profileDone, label: "Complete your business profile", to: "/settings" },
    { done: !!stats.website, label: "Create your website", to: "/ai" },
    { done: stats.menuCount > 0, label: "Add your menu items", to: "/menu" },
    { done: !!stats.website?.is_published, label: "Publish your website", to: "/settings" },
    { done: stats.totalOrders > 0, label: "Share your link and get your first order", to: "/share" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  const actions = [
    { to: "/menu", icon: Plus, title: "Add a menu item", text: "Price, photo and category" },
    { to: "/editor", icon: Palette, title: "Edit your website", text: "Text, colours and photos" },
    { to: "/ai", icon: Sparkles, title: "Write with AI", text: "A fresh first draft" },
    { to: "/share", icon: QrCode, title: "Print a QR poster", text: "For tables and the door" },
  ];

  return (
    <Stagger className="mx-auto max-w-6xl space-y-6 p-6">
      <Item className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-600">{greeting()},</p>
          <h1 className="text-3xl font-bold tracking-tight">{business.name}</h1>
        </div>
        {stats.website?.is_published && (
          <a
            href={"/s/" + business.slug}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-sage-300 bg-white px-4 py-2 text-sm font-medium hover:bg-sage-100"
          >
            View my website <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </Item>

      <Item className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={ShoppingBag}
          tone="bg-forest-900/10 text-forest-800"
          label="Orders today"
          value={today.count}
          caption={delta === null ? "Orders placed today" : (delta >= 0 ? "Up " : "Down ") + Math.abs(delta) + "% from yesterday"}
        />
        <Kpi
          icon={BellRing}
          tone="bg-amber-100 text-amber-700"
          label="Waiting for you"
          value={newOrders}
          caption={newOrders > 0 ? "New orders to confirm" : "No new orders right now"}
        />
        <Kpi
          icon={Banknote}
          tone="bg-green-100 text-green-700"
          label="Sales today"
          value={today.revenue}
          format={(n) => money(n)}
          caption="Cash on delivery, cancelled excluded"
        />
        <Kpi
          icon={UtensilsCrossed}
          tone="bg-purple-100 text-purple-700"
          label="Menu items"
          value={stats.menuCount}
          caption={stats.website?.is_published ? "Live on your website" : "Website not published yet"}
        />
      </Item>

      <div className="grid gap-6 lg:grid-cols-3">
        <Item className="lg:col-span-2">
          <Card className="h-full">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Orders, last 7 days</h2>
                <p className="text-xs text-slate-500">{days.reduce((s, d) => s + d.count, 0)} orders, {money(days.reduce((s, d) => s + d.revenue, 0))}</p>
              </div>
              <Link to="/orders" className="inline-flex items-center gap-1 text-sm font-medium text-forest-700 hover:underline">
                All orders <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-6 flex h-44 items-end gap-3">
              {days.map((d, i) => {
                const isToday = i === 6;
                return (
                  <div key={d.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={d.count + " orders, " + money(d.revenue)}>
                    <span className="text-xs font-semibold text-slate-600">{d.count}</span>
                    <div className="flex w-full flex-1 items-end">
                      <motion.div
                        className={"w-full rounded-t-xl " + (isToday ? "bg-amber-500" : "bg-sage-300")}
                        initial={{ height: 0 }}
                        animate={{ height: Math.max(4, (d.count / max) * 100) + "%" }}
                        transition={{ duration: 0.7, delay: 0.15 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    <span className={"text-xs " + (isToday ? "font-semibold text-slate-900" : "text-slate-500")}>
                      {d.date.toLocaleDateString("en-US", { weekday: "short" })}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </Item>

        <Item>
          <Card className="h-full">
            {doneCount < steps.length ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Get set up</h2>
                  <span className="text-xs font-semibold text-slate-600">{doneCount} of {steps.length}</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-sage-200">
                  <motion.div
                    className="h-full rounded-full bg-amber-500"
                    initial={{ width: 0 }}
                    animate={{ width: (doneCount / steps.length) * 100 + "%" }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                </div>
                <ul className="mt-4 space-y-2">
                  {steps.map((s) => (
                    <li key={s.label}>
                      <Link to={s.to} className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm hover:bg-sage-100">
                        <span className={"grid h-6 w-6 shrink-0 place-items-center rounded-full border " + (s.done ? "border-forest-700 bg-forest-700 text-white" : "border-sage-300")}>
                          {s.done && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span className={s.done ? "text-slate-500 line-through" : "font-medium"}>{s.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="flex h-full flex-col items-start justify-center gap-2">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-green-100 text-green-700"><Check className="h-5 w-5" /></span>
                <h2 className="font-semibold">You are all set up</h2>
                <p className="text-sm text-slate-600">Your business is online and has taken its first order.</p>
              </div>
            )}
          </Card>
        </Item>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Item className="lg:col-span-2">
          <Card className="h-full">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Recent orders</h2>
              <Link to="/orders" className="inline-flex items-center gap-1 text-sm font-medium text-forest-700 hover:underline">
                Open orders <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="mt-6 text-sm text-slate-600">No orders in the last 7 days yet. Share your link to get the first one.</p>
            ) : (
              <ul className="mt-4 divide-y divide-sage-200">
                {recent.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">#{o.order_no} · {o.customer_name}</p>
                      <p className="text-xs text-slate-500">{new Date(o.created_at).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{money(o.total)}</span>
                      <span className={"rounded-full px-3 py-1 text-xs font-medium " + STATUS_STYLE[o.status]}>{STATUS_LABEL[o.status]}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Item>

        <Item>
          <Card className="h-full">
            <h2 className="font-semibold">Quick actions</h2>
            <div className="mt-4 grid gap-3">
              {actions.map((a) => (
                <HoverCard key={a.to}>
                  <Link to={a.to} className="flex items-center gap-3 rounded-2xl border border-sage-200 bg-cream p-3 hover:border-forest-700/40">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest-900 text-white"><a.icon className="h-5 w-5" /></span>
                    <span>
                      <span className="block text-sm font-semibold">{a.title}</span>
                      <span className="block text-xs text-slate-500">{a.text}</span>
                    </span>
                  </Link>
                </HoverCard>
              ))}
            </div>
          </Card>
        </Item>
      </div>
    </Stagger>
  );
}