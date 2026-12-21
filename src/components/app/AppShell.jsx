import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  LayoutDashboard, ShoppingBag, UtensilsCrossed, Palette, Sparkles, QrCode,
  Settings, LogOut, Menu as MenuIcon, X, SwatchBook, Inbox, GraduationCap, Briefcase, Package, LayoutGrid,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Users,
} from "lucide-react";
import { industryFromType, industryInfo } from "../../templates/industries.js";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { takePendingInvite } from "../../lib/team.js";
import AppearanceDialog from "../ui/AppearanceDialog.jsx";
import FloatingAiButton from "../ui/FloatingAiButton.jsx";
import ThemeToggle from "../ui/ThemeToggle.jsx";
import AssistantPanel from "../assistant/AssistantPanel.jsx";

// Schools and consultancies take enquiries, not orders, and call their list "Programmes" or "Services".
// Staff handle orders and enquiries only, so the website and product tools are hidden from them.
function navFor(business, role) {
  const info = industryInfo(industryFromType(business?.business_type));
  const school = industryFromType(business?.business_type) === "school";
  if (role === "staff") {
    return [
      { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
      ...(info.ordering ? [{ to: "/orders", label: "Orders", icon: ShoppingBag, badge: "orders" }] : []),
      { to: "/enquiries", label: "Enquiries", icon: Inbox, badge: "enquiries" },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck },
      ...(school ? SCHOOL_NAV : []),
    ];
  }
  return [
    { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
    ...(info.ordering ? [{ to: "/orders", label: "Orders", icon: ShoppingBag, badge: "orders" }] : []),
    { to: "/enquiries", label: "Enquiries", icon: Inbox, badge: "enquiries" },
    { to: "/menu", label: info.itemsNav, icon: ITEM_ICON[industryFromType(business?.business_type)] },
    { to: "/people", label: "People", icon: Users },
    { to: "/attendance", label: "Attendance", icon: CalendarCheck },
    ...(school ? SCHOOL_NAV : []),
    ...NAV_TOOLS,
  ];
}

const ITEM_ICON = { food: UtensilsCrossed, store: Package, school: GraduationCap, consultancy: Briefcase, general: LayoutGrid };

const SCHOOL_NAV = [
  { to: "/classes", label: "Classes", icon: BookOpen },
  { to: "/marks", label: "Marks", icon: ClipboardCheck },
];

const NAV_TOOLS = [
  { to: "/editor", label: "Website editor", icon: Palette },
  { to: "/ai", label: "AI builder", icon: Sparkles },
  { to: "/share", label: "Share and QR", icon: QrCode },
];
const NAV_ACCOUNT = [{ to: "/settings", label: "Settings", icon: Settings }];

function SideLink({ item, pillId, badges, onNavigate }) {
  const count = item.badge ? badges[item.badge] || 0 : 0;
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === "/dashboard"}
      onClick={onNavigate}
      className={({ isActive }) =>
        "relative flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors " +
        (isActive ? "" : "hover:bg-forest-800")
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId={pillId}
              className="absolute inset-0 rounded-xl bg-amber-500"
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
            />
          )}
          <span className={"relative flex items-center gap-3 " + (isActive ? "text-forest-950" : "text-sage-200")}>
            <Icon className="h-[18px] w-[18px]" />
            {item.label}
          </span>
          {count > 0 && (
            <span className="relative ml-auto rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-semibold text-white">
              {count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

function SidebarBody({ pillId, business, role, email, badges, onNavigate, onLogout, onAppearance }) {
  const initials = (business?.name || email || "N").trim().slice(0, 2).toUpperCase();
  return (
    <div className="light-zone glass-dark flex h-full flex-col border-r text-sage-100">
      <div className="flex items-center gap-3 px-6 pb-6 pt-7">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-500 font-bold text-forest-950">N</span>
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-tight tracking-wide text-white">NIRMAAN</p>
          <p className="text-xs text-sage-300">Business dashboard</p>
        </div>
        <ThemeToggle className="-mr-2 hidden text-sage-200 lg:grid" />
      </div>

      <nav className="space-y-1 px-4" aria-label="Main">
        {navFor(business, role).map((item) => (
          <SideLink key={item.to} item={item} pillId={pillId} badges={badges} onNavigate={onNavigate} />
        ))}
      </nav>

      <p className="mt-7 px-6 text-xs font-semibold uppercase tracking-widest text-sage-300/70">Account</p>
      <nav className="mt-2 space-y-1 px-4" aria-label="Account">
        {NAV_ACCOUNT.map((item) => (
          <SideLink key={item.to} item={item} pillId={pillId} badges={badges} onNavigate={onNavigate} />
        ))}
        <button
          onClick={onAppearance}
          className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-sage-200 transition-colors hover:bg-forest-800"
        >
          <SwatchBook className="h-[18px] w-[18px]" /> Appearance
        </button>
      </nav>

      <div className="mt-auto p-4">
        <div className="space-y-3 rounded-2xl bg-forest-800/80 p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-200 text-sm font-bold text-forest-900">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{business?.name || "Your business"}</p>
              <p className="truncate text-xs text-sage-300">{email}</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-forest-900 py-2 text-xs font-medium text-sage-100 hover:bg-forest-950"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [business, setBusiness] = useState(null);
  const [role, setRole] = useState(null);
  const [ready, setReady] = useState(false);
  const [newOrders, setNewOrders] = useState(0);
  const [newEnquiries, setNewEnquiries] = useState(0);
  const [open, setOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [assistantSide, setAssistantSide] = useState(/** @type {null | "left" | "right"} */ (null));

  const loadBusiness = useCallback(async () => {
    const { data } = await supabase
      .from("memberships")
      .select("role, businesses(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1);
    setBusiness(data && data.length > 0 ? data[0].businesses : null);
    setRole(data && data.length > 0 ? data[0].role : null);
    setReady(true);
  }, [user.id]);

  // Opened an invite link before logging in: finish joining now.
  useEffect(() => {
    const code = takePendingInvite();
    if (code) navigate("/join/" + code, { replace: true });
  }, [navigate]);

  useEffect(() => {
    loadBusiness();
  }, [loadBusiness]);

  // The red numbers on "Orders" and "Enquiries": checked on every page change and every 30 seconds.
  useEffect(() => {
    if (!business) return;
    let cancelled = false;
    const countOf = (table) =>
      supabase.from(table).select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("status", "new");
    async function countNew() {
      const [orders, enquiries] = await Promise.all([countOf("orders"), countOf("enquiries")]);
      if (cancelled) return;
      setNewOrders(orders.count || 0);
      // Before the enquiries migration is applied the table is missing: show no number.
      setNewEnquiries(enquiries.error ? 0 : enquiries.count || 0);
    }
    countNew();
    const timer = setInterval(countNew, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [business, location.pathname]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    await signOut();
    navigate("/login");
  }

  const badges = { orders: newOrders, enquiries: newEnquiries };

  // "(3) NIRMAAN" in the browser tab, so new orders and enquiries are seen from other tabs too.
  const waiting = newOrders + newEnquiries;
  useEffect(() => {
    document.title = (waiting > 0 ? "(" + waiting + ") " : "") + "NIRMAAN";
  }, [waiting]);
  const sidebarProps = { business, role, email: user.email, badges, onLogout: handleLogout, onAppearance: () => setAppearanceOpen(true) };

  return (
    <div className="app-shell app-aurora min-h-screen text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <SidebarBody pillId="nav-pill-desktop" {...sidebarProps} />
      </aside>

      <header className="light-zone glass-dark sticky top-0 z-30 flex items-center justify-between px-4 py-3 text-white lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg p-1.5 hover:bg-forest-800">
          <MenuIcon className="h-6 w-6" />
        </button>
        <span className="font-bold tracking-wide">NIRMAAN</span>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link to="/orders" aria-label="Orders" className="relative rounded-lg p-1.5 hover:bg-forest-800">
          <ShoppingBag className="h-6 w-6" />
          {newOrders + newEnquiries > 0 && (
            <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-500 px-1.5 text-[10px] font-semibold">{newOrders + newEnquiries}</span>
          )}
          </Link>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              key="drawer"
              className="fixed inset-y-0 left-0 z-50 w-72 lg:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
            >
              <button
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-sage-200 hover:bg-forest-800"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarBody pillId="nav-pill-mobile" onNavigate={() => setOpen(false)} {...sidebarProps} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-64">
        <div className="app-content">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet context={{ business, role, ready, refreshBusiness: loadBusiness, newOrders, newEnquiries }} />
          </motion.div>
        </div>
      </div>

      <FloatingAiButton
        label={assistantSide ? "Close the assistant" : "Open the assistant"}
        onOpen={(side) => setAssistantSide((open) => (open ? null : side))}
        hidden={location.pathname === "/ai"}
      />
      <AnimatePresence>
        {assistantSide && business && location.pathname !== "/ai" && (
          <AssistantPanel key="assistant" business={business} role={role} side={assistantSide} onClose={() => setAssistantSide(null)} />
        )}
      </AnimatePresence>
      <AppearanceDialog open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
    </div>
  );
}