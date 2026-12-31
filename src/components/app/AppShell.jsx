import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  LogOut, Menu as MenuIcon, X, SlidersHorizontal, Store, PanelLeftClose, PanelLeftOpen, Search, Moon, Sun, Bot, Globe, MoreHorizontal,
} from "lucide-react";
import { withModules } from "../../lib/modules.js";
import { hasModule } from "../../platform/registry.js";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { businessAddress, businessFromAddress, pickMembership, rememberBusiness, rememberRows, savedBusiness, savedRows } from "../../lib/workspace.js";
import { takePendingInvite } from "../../lib/team.js";
import { resolveMode } from "../../lib/appearance.js";
import PageGuard from "../common/PageGuard.jsx";
import PageLoading from "../common/PageLoading.jsx";
import AppearanceDialog from "../ui/AppearanceDialog.jsx";
import AppearanceSync from "./AppearanceSync.jsx";
import BusinessSwitcher from "./BusinessSwitcher.jsx";
import AlertsMenu from "./AlertsMenu.jsx";
import { NEEDS_YOU_QUERY } from "../../lib/payments.js";
import { usePaymentRights } from "../../lib/usePaymentRights.js";
import CommandPalette from "./CommandPalette.jsx";
import { bottomNavFor, navGroupsFor } from "./nav.js";
import { warmPages } from "../../pageCode.js";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import FloatingAiButton from "../ui/FloatingAiButton.jsx";
import ThemeToggle from "../ui/ThemeToggle.jsx";
import AssistantPanel from "../assistant/AssistantPanel.jsx";
import { useSwipeTabs } from "./useSwipeTabs.js";
import TabDeck from "./TabDeck.jsx";
import TabMarker from "./TabMarker.jsx";
import { LogoMark, LogoWords } from "../ui/Logo.jsx";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const NO_PAGES = {};
const SHORTCUT = isMac ? "⌘K" : "Ctrl K";

function SideLink({ item, pillId, badges, onNavigate, iconsOnly = false }) {
  const count = item.badge ? badges[item.badge] || 0 : 0;
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === "/dashboard"}
      onClick={onNavigate}
      title={iconsOnly ? item.label : undefined}
      aria-label={iconsOnly ? item.label + (count ? `, ${count} new` : "") : undefined}
      className={({ isActive }) =>
        "relative flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors " +
        (iconsOnly ? "justify-center px-0 " : "px-4 py-2.5 ") +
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
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            {!iconsOnly && item.label}
          </span>
          {count > 0 && (
            <span className={(iconsOnly ? "absolute right-1.5 top-1 px-1.5 " : "relative ml-auto px-2 py-0.5 ") + "rounded-full bg-red-500 text-[11px] font-semibold text-white"}>
              {count > 99 ? "99+" : count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

function SidebarBody({ pillId, business, memberships, onFindBusiness, role, email, badges, onNavigate, onLogout, onAppearance, iconsOnly = false, onToggleIcons }) {
  const initials = (business?.name || email || "N").trim().slice(0, 2).toUpperCase();
  const linkProps = { pillId, badges, onNavigate, iconsOnly };
  return (
    <div className="light-zone glass-dark flex h-full flex-col border-x text-sage-100">
      <div className={"flex items-center gap-3 pb-5 pt-6 " + (iconsOnly ? "justify-center px-3" : "px-6")}>
        <LogoMark className={iconsOnly ? "h-7" : "h-8"} />
        {!iconsOnly && (
          <div className="min-w-0 flex-1">
            <LogoWords className="h-3.5 text-white" />
            <p className="mt-1.5 text-xs text-sage-300">Business dashboard</p>
          </div>
        )}
      </div>

      {!iconsOnly && <BusinessSwitcher business={business} memberships={memberships} />}
      {iconsOnly && memberships.length > 1 && (
        <button type="button" onClick={onFindBusiness} title={"Switch business (now " + (business?.name ?? "") + ")"} aria-label="Switch business"
          className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-lg text-sage-200 hover:bg-forest-800">
          <Store className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      )}

      {/* Scrolls on short screens so the account card below always stays in view. */}
      <div className={"min-h-0 flex-1 touch-pan-y overflow-y-auto pb-3 " + (iconsOnly ? "px-3" : "px-4")}>
        {navGroupsFor(business, role).map((group, gi) => {
          const last = group.label === "Account";
          return (
            <nav key={group.label ?? "top"} aria-label={group.label ?? "Main"} className={gi > 0 ? (iconsOnly ? "mt-3 border-t border-white/10 pt-3" : "mt-5") : ""}>
              {group.label && !iconsOnly && (
                <p className="mb-1.5 px-4 text-[11px] font-semibold uppercase tracking-widest text-sage-300/80">{group.label}</p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <SideLink key={item.to} item={item} {...linkProps} />
                ))}
                {last && (
                  <>
                    <button
                      type="button"
                      onClick={onAppearance}
                      title={iconsOnly ? "Customise" : undefined}
                      aria-label={iconsOnly ? "Customise" : undefined}
                      className={"flex min-h-11 w-full items-center gap-3 rounded-xl text-sm font-medium text-sage-200 transition-colors hover:bg-forest-800 " + (iconsOnly ? "justify-center" : "px-4 py-2.5")}
                    >
                      <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" /> {!iconsOnly && "Customise"}
                    </button>
                    {onToggleIcons && (
                      <button
                        type="button"
                        onClick={onToggleIcons}
                        title={iconsOnly ? "Show names in the sidebar" : undefined}
                        aria-label={iconsOnly ? "Show names in the sidebar" : undefined}
                        className={"hidden min-h-11 w-full items-center gap-3 rounded-xl text-sm font-medium text-sage-200 transition-colors hover:bg-forest-800 lg:flex " + (iconsOnly ? "justify-center" : "px-4 py-2.5")}
                      >
                        {iconsOnly ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" /> : <><PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" /> Icons only</>}
                      </button>
                    )}
                  </>
                )}
              </div>
            </nav>
          );
        })}
      </div>

      {iconsOnly ? (
        <div className="grid justify-items-center gap-2 p-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-sage-200 text-sm font-bold text-forest-900" title={(business?.name || "") + " · " + email}>
            {initials}
          </span>
          <button type="button" onClick={onLogout} title="Log out" aria-label="Log out" className="grid h-11 w-11 place-items-center rounded-lg text-sage-200 hover:bg-forest-800">
            <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      ) : (
      <div className="p-4 pt-1">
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
            type="button"
            onClick={onLogout}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-forest-900 text-sm font-medium text-sage-100 hover:bg-forest-950"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>
      )}
    </div>
  );
}

/** @param {{ pages?: Record<string, any> }} props the pages by address, for the bottom tabs */
export default function AppShell({ pages = NO_PAGES }) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [business, setBusiness] = useState(null);
  const [role, setRole] = useState(null);
  const [memberships, setMemberships] = useState(/** @type {any[]} */ ([]));
  const openId = useRef(/** @type {string | null} */ (null));
  const [ready, setReady] = useState(false);
  const [newOrders, setNewOrders] = useState(0);
  const [newPayments, setNewPayments] = useState(0);
  const canCheck = usePaymentRights(hasModule(business, "commerce.orders") ? business : null, role);
  const [newEnquiries, setNewEnquiries] = useState(0);
  const [newMessages, setNewMessages] = useState(0);
  const [newAdmissions, setNewAdmissions] = useState(0);
  const [newBookings, setNewBookings] = useState(0);
  const [open, setOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const { appearance, update: updateAppearance } = useAppearance();
  const [searchOpen, setSearchOpen] = useState(false);
  const [assistantSide, setAssistantSide] = useState(/** @type {null | "left" | "right"} */ (null));

  const shownRows = useRef("");
  const showBusiness = useCallback((/** @type {any[]} */ rows) => {
    // The same answer again changes nothing, so the open page does not load twice.
    const version = JSON.stringify(rows);
    if (shownRows.current === version) return;
    shownRows.current = version;
    const mine = rows.filter((m) => m.businesses).map((m) => ({ ...m, businesses: withModules(m.businesses) }));
    // Asked for in the address (switching, a new team, a tapped alert), else what is open now, else the last choice.
    const asked = businessFromAddress(window.location.search);
    const chosen = pickMembership(mine, [asked.id, openId.current, savedBusiness(user.id)]);
    if (asked.id) navigate(window.location.pathname + asked.search, { replace: true });
    if (chosen && chosen.businesses.id === asked.id) rememberBusiness(user.id, asked.id);
    openId.current = chosen?.businesses.id ?? null;
    setMemberships(mine);
    setBusiness(chosen?.businesses ?? null);
    setRole(chosen?.role ?? null);
    setReady(true);
  }, [user.id, navigate]);

  const loadBusiness = useCallback(async () => {
    const load = (/** @type {string} */ columns) => supabase
      .from("memberships")
      .select(columns)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .order("business_id");
    let res = await load("role, businesses(*, business_modules(module_id, is_on))");
    // A database without the module switches (before migration 0035) refuses the first question.
    if (res.error) res = await load("role, businesses(*)");
    // The connection failed: keep the open business on screen instead of offering to create one.
    if (res.error && openId.current) return;
    const rows = /** @type {any[]} */ (res.data ?? []);
    if (!res.error) rememberRows(user.id, rows);
    showBusiness(rows);
  }, [user.id, showBusiness]);

  // Opened an invite link before logging in: finish joining now.
  useEffect(() => {
    const code = takePendingInvite();
    if (code) navigate("/join/" + code, { replace: true });
  }, [navigate]);

  useEffect(() => {
    // Start with what this device remembers, unless the address asks for a business it does not know.
    const kept = savedRows(user.id);
    const asked = businessFromAddress(window.location.search).id;
    if (kept.some((m) => m.businesses && (!asked || m.businesses.id === asked))) showBusiness(kept);
    loadBusiness();
  }, [user.id, showBusiness, loadBusiness]);

  // The red numbers on "Orders", "Enquiries", "Messages", "Admissions" and "Bookings": checked on every page change, every 30 seconds,
  // and right after messages are read (the Messages page sends "nirmaan:recount").
  useEffect(() => {
    if (!business) return;
    let cancelled = false;
    const school = hasModule(business, "school.family");
    const takesAdmissions = hasModule(business, "school.admissions");
    const countOf = (table) =>
      supabase.from(table).select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("status", "new");
    const none = Promise.resolve({ data: 0, count: 0, error: null });
    async function countNew() {
      const [orders, payments, enquiries, messages, admissions, bookings] = await Promise.all([
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("business_id", business.id).or(NEEDS_YOU_QUERY),
        // Payments that customers sent. Empty for staff who may not check them (the database decides).
        hasModule(business, "commerce.orders") ? supabase.from("payment_submissions").select("id", { count: "exact", head: true }).eq("business_id", business.id).in("status", ["sent", "checking"]) : none,
        countOf("enquiries"),
        school ? supabase.rpc("chat_unread_total", { p_business_id: business.id }) : none,
        // Only the owner and admins can read applications.
        takesAdmissions && role !== "staff" ? countOf("admission_applications") : none,
        hasModule(business, "service.bookings") ? countOf("bookings") : none,
      ]);
      if (cancelled) return;
      setNewOrders(orders.count || 0);
      setNewPayments(payments.error ? 0 : payments.count || 0);
      // Before a migration is applied its table or function is missing: show no number.
      setNewEnquiries(enquiries.error ? 0 : enquiries.count || 0);
      setNewMessages(messages.error ? 0 : Number(messages.data) || 0);
      setNewAdmissions(admissions.error ? 0 : admissions.count || 0);
      setNewBookings(bookings.error ? 0 : bookings.count || 0);
    }
    countNew();
    const timer = setInterval(countNew, 30000);
    window.addEventListener("nirmaan:recount", countNew);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("nirmaan:recount", countNew);
    };
  }, [business, role, location.pathname]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    await signOut();
    navigate("/login");
  }

  const badges = { orders: newOrders, payments: newPayments, enquiries: newEnquiries, messages: newMessages, admissions: newAdmissions, bookings: newBookings };

  // "(3) NIRMAAN" in the browser tab, so new orders, enquiries and messages are seen from other tabs too.
  const waiting = newOrders + newPayments + newEnquiries + newMessages + newAdmissions + newBookings;
  useEffect(() => {
    document.title = (waiting > 0 ? "(" + waiting + ") " : "") + "NIRMAAN";
  }, [waiting]);
  const sidebarProps = { business, memberships, onFindBusiness: () => setSearchOpen(true), role, email: user.email, badges, onLogout: handleLogout, onAppearance: () => setAppearanceOpen(true) };
  const iconsOnly = appearance.sidebar === "icons";
  const ordering = hasModule(business, "commerce.orders");
  const groups = useMemo(() => navGroupsFor(business, role), [business, role]);
  useEffect(() => (business ? warmPages(groups.flatMap((g) => g.items.map((item) => item.to))) : undefined), [business, groups]);
  // The editor is a workspace with its own bars, so the phone's bottom bar steps aside there.
  const showBottomNav = location.pathname !== "/editor";
  const tabs = useMemo(() => bottomNavFor(groups), [groups]);
  const tabPaths = useMemo(() => tabs.map((t) => t.to), [tabs]);
  const shell = useMemo(() => ({ business, role, ready, refreshBusiness: loadBusiness, newOrders, newEnquiries, newBookings }),
    [business, role, ready, loadBusiness, newOrders, newEnquiries, newBookings]);
  const tabIndex = showBottomNav ? tabs.findIndex((t) => t.to === location.pathname) : -1;
  const inDeck = tabIndex >= 0 && Boolean(pages[location.pathname]);
  const swipe = useSwipeTabs({
    paths: tabPaths, index: inDeck ? tabIndex : -1, moreOpen: open, path: location.pathname,
    onGo: (i) => navigate(tabs[i].to), onMore: () => setOpen(true),
  });
  const dark = resolveMode(appearance.mode) === "dark";

  // Ctrl+K / Cmd+K opens search from anywhere in the dashboard.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Only real pages and actions that already work; nothing here is a placeholder.
  const commands = useMemo(() => {
    const pages = groups.flatMap((g) =>
      g.items.map((item) => ({
        id: "go" + item.to, label: item.label, group: g.label ?? "Page", icon: item.icon, keywords: item.keywords,
        run: () => navigate(item.to),
      })),
    );
    const actions = [
      { id: "customise", label: "Customise the look", group: "Action", icon: SlidersHorizontal, keywords: "appearance theme colours colors font text size density", run: () => setAppearanceOpen(true) },
      {
        id: "mode", label: dark ? "Switch to light mode" : "Switch to dark mode", group: "Action", icon: dark ? Sun : Moon, keywords: "dark light night theme",
        run: () => updateAppearance({ mode: dark ? "light" : "dark" }),
      },
      ...(location.pathname !== "/ai" && business
        ? [{ id: "assistant", label: "Ask the assistant", group: "Action", icon: Bot, keywords: "ai help chat question", run: () => setAssistantSide("right") }]
        : []),
      ...(business?.is_published && business?.slug
        ? [{ id: "site", label: "View my live website", group: "Action", icon: Globe, keywords: "public site open", run: () => window.open("/s/" + business.slug, "_blank", "noopener") }]
        : []),
      ...memberships.filter((m) => m.businesses.id !== business?.id).map((m) => ({
        id: "business" + m.businesses.id, label: "Switch to " + m.businesses.name, group: "Business", icon: Store, keywords: "change open other business shop school",
        run: () => window.location.assign(businessAddress(m.businesses.id)),
      })),
      { id: "logout", label: "Log out", group: "Action", icon: LogOut, keywords: "sign out exit", run: handleLogout },
    ];
    return [...pages, ...actions];
    // handleLogout is recreated each render but only reads stable values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, dark, business, memberships, location.pathname, navigate, updateAppearance]);

  const searchButton = (
    <button
      type="button"
      onClick={() => setSearchOpen(true)}
      aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
      className="flex min-h-11 w-full max-w-sm items-center gap-3 rounded-xl border border-sage-200 bg-white/70 px-3.5 text-sm text-slate-500 transition-colors hover:border-sage-300 hover:text-slate-700"
    >
      <Search className="h-4 w-4" aria-hidden="true" />
      <span className="flex-1 text-left">Search pages and actions</span>
      <kbd className="rounded-md border border-sage-200 bg-sage-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-slate-500">{SHORTCUT}</kbd>
    </button>
  );

  return (
    <div className="app-shell app-aurora min-h-screen text-slate-900" data-bottom-nav={showBottomNav ? "on" : undefined}>
      <AppearanceSync />
      <aside className={"fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 lg:block " + (iconsOnly ? "w-20" : "w-64")}>
        <SidebarBody pillId="nav-pill-desktop" iconsOnly={iconsOnly}
          onToggleIcons={() => updateAppearance({ sidebar: iconsOnly ? "full" : "icons" })} {...sidebarProps} />
      </aside>

      {/* Phone and tablet bar. h-16 matches the desktop bar, so pages can stick below either with top-16. */}
      <header className="light-zone glass-dark sticky top-0 z-30 flex h-16 items-center gap-1 px-2 text-white lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-forest-800">
          <MenuIcon className="h-6 w-6" aria-hidden="true" />
        </button>
        <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden px-1">
          <LogoMark className="h-6" />
          {memberships.length > 1 && business
            ? <span className="truncate text-sm font-semibold">{business.name}</span>
            : <LogoWords className="hidden h-3 min-[400px]:block" />}
        </span>
        <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search pages and actions" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-forest-800">
          <Search className="h-5 w-5" aria-hidden="true" />
        </button>
        <ThemeToggle />
        <AlertsMenu business={business} ordering={ordering} canCheck={canCheck === true} count={newOrders + newPayments + newEnquiries + newBookings} />
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, pointerEvents: "auto" }}
              exit={{ opacity: 0, pointerEvents: "none" }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              key="drawer"
              className="phone-menu fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] lg:hidden"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              // It also follows a finger to the right, back to where it came from.
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 0, right: 1 }}
              dragDirectionLock
              onDragEnd={(_, info) => { if (info.offset.x > 80 || info.velocity.x > 400) setOpen(false); }}
            >
              <button
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="absolute right-2 top-5 z-10 grid h-11 w-11 place-items-center rounded-lg text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarBody pillId="nav-pill-mobile" onNavigate={() => setOpen(false)} {...sidebarProps} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={"transition-[padding] duration-200 " + (iconsOnly ? "lg:pl-20" : "lg:pl-64") + (showBottomNav ? " pb-[var(--shell-bottom)] lg:pb-0" : "")}>
        {/* Desktop bar: search, light/dark and alerts. */}
        <header className="sticky top-0 z-20 hidden h-16 items-center gap-3 border-b border-sage-200 bg-cream/85 px-8 backdrop-blur-md lg:flex">
          {searchButton}
          <div className="ml-auto flex items-center gap-1 text-slate-600">
            <ThemeToggle className="hover:!bg-sage-100" />
            <AlertsMenu business={business} ordering={ordering} canCheck={canCheck === true} count={newOrders + newPayments + newEnquiries + newBookings} tone="light" />
          </div>
        </header>
        {/* On a tab's page, sideways fingers belong to the swipe; scrolling and zooming stay with the browser. */}
        <div ref={swipe.areaRef} className={"app-content relative" + (inDeck ? " swipe-area" : "")}>
          <TabDeck pages={pages} tabs={tabPaths} path={location.pathname} next={swipe.next === null ? null : tabPaths[swipe.next]} context={shell} />
          {!inDeck && (
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Inside the part that is new for every page: a tap answers at once, also while the page still downloads. */}
              <PageGuard>
                <Suspense fallback={<PageLoading />}>
                  <Outlet context={shell} />
                </Suspense>
              </PageGuard>
            </motion.div>
          )}
        </div>
      </div>

      {showBottomNav && (
        <nav
          aria-label="Quick"
          className="light-zone glass-dark fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 pb-[env(safe-area-inset-bottom)] text-sage-200 lg:hidden"
        >
          {(tabIndex >= 0 || open) && <TabMarker marker={swipe.marker} columns={5} />}
          {tabs.map((item) => {
            const Icon = item.icon;
            const count = item.badge ? badges[item.badge] || 0 : 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/dashboard"}
                aria-label={count ? `${item.label}, ${count} new` : undefined}
                className={({ isActive }) =>
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium " + (isActive ? "text-amber-400" : "hover:text-white")
                }
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {count > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white" aria-hidden="true">
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate px-1">{item.label}</span>
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setOpen(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium hover:text-white">
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            More
          </button>
        </nav>
      )}

      <FloatingAiButton
        label={assistantSide ? "Close the assistant" : "Open the assistant"}
        onOpen={(side) => setAssistantSide((open) => (open ? null : side))}
        // Hidden where it would sit on top of the page's own controls (the AI builder, the chat box).
        hidden={location.pathname === "/ai" || location.pathname === "/messages"}
      />
      <AnimatePresence>
        {assistantSide && business && location.pathname !== "/ai" && (
          <AssistantPanel key="assistant" business={business} role={role} side={assistantSide} onClose={() => setAssistantSide(null)} />
        )}
      </AnimatePresence>
      <AppearanceDialog open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} commands={commands} />
    </div>
  );
}