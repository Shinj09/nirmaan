import {
  LayoutDashboard, ShoppingBag, UtensilsCrossed, Palette, Sparkles, QrCode, Settings, Inbox,
  GraduationCap, Briefcase, Package, LayoutGrid, BookOpen, CalendarCheck, ClipboardCheck, Users, Megaphone, CalendarDays, MessagesSquare, Wallet, UserPlus, CalendarClock, Contact, Receipt, ChartColumn, BadgeCheck,
} from "lucide-react";
import { hasModule, industryOf } from "../../platform/registry.js";
import { industryInfo } from "../../templates/industries.js";

// The dashboard's pages, grouped the same way in the sidebar, the phone bar and Ctrl+K search.
// `keywords` are other words people might type to find a page.

const ITEM_ICON = { food: UtensilsCrossed, store: Package, school: GraduationCap, consultancy: Briefcase, general: LayoutGrid };

/**
 * @typedef {{ to: string, label: string, icon: any, badge?: "orders" | "payments" | "enquiries" | "messages" | "admissions" | "bookings", keywords?: string }} NavItem
 * @typedef {{ label: string | null, items: NavItem[] }} NavGroup
 */

/**
 * Every page names the module it belongs to, and shows only when the business has that module.
 * Staff handle daily work only, so the website, item and money pages are hidden from them.
 * @returns {NavGroup[]}
 */
export function navGroupsFor(business, role) {
  const { site } = industryOf(business);
  const info = industryInfo(site);
  /** @param {(NavItem & { module: string })[]} items @returns {NavItem[]} */
  const shown = (items) => items.filter((i) => hasModule(business, i.module)).map(({ module: _module, ...item }) => item);

  // A restaurant without online orders still finds its tables there.
  const onlyTables = !hasModule(business, "commerce.orders") && hasModule(business, "commerce.tables");

  const daily = shown([
    { module: "service.bookings", to: "/bookings", label: "Bookings", icon: CalendarClock, badge: "bookings", keywords: "appointments salon times services opening hours" },
    { module: onlyTables ? "commerce.tables" : "commerce.orders", to: "/orders", label: onlyTables ? "Tables" : "Orders", icon: ShoppingBag, badge: "orders", keywords: "sales cod delivery customers tables" },
    { module: "commerce.orders", to: "/payments", label: "Payments", icon: BadgeCheck, badge: "payments", keywords: "verify confirm paid esewa khalti bank qr screenshot transaction reject refund" },
    { module: "core.enquiries", to: "/enquiries", label: "Enquiries", icon: Inbox, badge: "enquiries", keywords: "messages leads admissions contact" },
    { module: "core.customers", to: "/sales", label: "Record a sale", icon: Receipt, keywords: "walk-in counter cash sell pos billing income" },
    { module: "core.people", to: "/attendance", label: "Attendance", icon: CalendarCheck, keywords: "present absent register" },
    // Schools: the staff room, class chats and private conversations with parents.
    { module: "school.family", to: "/messages", label: "Messages", icon: MessagesSquare, badge: "messages", keywords: "chat staff room class parents guardians" },
  ]);
  const schoolItems = shown([
    { module: "school.classes", to: "/classes", label: "Classes", icon: BookOpen, keywords: "grades sections subjects" },
    { module: "school.marks", to: "/marks", label: "Marks", icon: ClipboardCheck, keywords: "exams results report cards" },
    { module: "school.notices", to: "/notices", label: "Notices", icon: Megaphone, keywords: "announcements circular news staff room" },
    { module: "school.notices", to: "/calendar", label: "Calendar", icon: CalendarDays, keywords: "holidays exams events bs nepali patro" },
  ]);
  const account = { label: "Account", items: [{ to: "/settings", label: "Settings", icon: Settings, keywords: "password team invite profile business details" }] };
  const overview = { label: null, items: [{ to: "/dashboard", label: "Overview", icon: LayoutDashboard, keywords: "home dashboard today" }] };

  if (role === "staff") {
    return [overview, { label: "Daily work", items: daily }, ...(schoolItems.length ? [{ label: "School", items: schoolItems }] : []), account];
  }
  return [
    overview,
    { label: "Daily work", items: daily },
    {
      label: schoolItems.length ? "School" : "Business",
      items: [
        ...shown([
          { module: "commerce.items", to: "/menu", label: info.itemsNav, icon: ITEM_ICON[site], keywords: "menu products items prices programmes services" },
          { module: "core.people", to: "/people", label: "People", icon: Users, keywords: "staff employees students teachers" },
          { module: "core.customers", to: "/customers", label: "Customers", icon: Contact, keywords: "clients buyers regulars notes phone numbers crm" },
        ]),
        ...schoolItems,
        // Fees and online applications are for the owner and admins only (staff never get this group).
        ...shown([
          { module: "school.fees", to: "/fees", label: "Fees", icon: Wallet, keywords: "fees payments receipts bills dues tuition money" },
          { module: "commerce.items", to: "/analytics", label: "Analytics and books", icon: ChartColumn, keywords: "reports sales best sellers profit loss expenses journal ledger accounts balance finance audit" },
          { module: "school.admissions", to: "/admissions", label: "Admissions", icon: UserPlus, badge: "admissions", keywords: "applications apply new students enrol enroll intake" },
        ]),
      ],
    },
    {
      label: "Website",
      items: shown([
        { module: "core.website", to: "/editor", label: "Website editor", icon: Palette, keywords: "design colours sections publish" },
        { module: "core.website", to: "/ai", label: "AI builder", icon: Sparkles, keywords: "generate write website" },
        { module: "core.website", to: "/share", label: "Share and QR", icon: QrCode, keywords: "qr code link poster" },
      ]),
    },
    account,
  ];
}

/** The first four pages, for the phone's bottom bar (a "More" button opens the rest). */
export function bottomNavFor(groups) {
  return groups.flatMap((g) => g.items).filter((i) => i.to !== "/settings").slice(0, 4);
}
