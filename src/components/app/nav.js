import {
  LayoutDashboard, ShoppingBag, UtensilsCrossed, Palette, Sparkles, QrCode, Settings, Inbox,
  GraduationCap, Briefcase, Package, LayoutGrid, BookOpen, CalendarCheck, ClipboardCheck, Users, Megaphone, CalendarDays, MessagesSquare, Wallet, UserPlus, CalendarClock,
} from "lucide-react";
import { industryFromType, industryInfo } from "../../templates/industries.js";
import { isSalon } from "../../lib/booking.js";

// The dashboard's pages, grouped the same way in the sidebar, the phone bar and Ctrl+K search.
// `keywords` are other words people might type to find a page.

const ITEM_ICON = { food: UtensilsCrossed, store: Package, school: GraduationCap, consultancy: Briefcase, general: LayoutGrid };

/**
 * @typedef {{ to: string, label: string, icon: any, badge?: "orders" | "enquiries" | "messages" | "admissions" | "bookings", keywords?: string }} NavItem
 * @typedef {{ label: string | null, items: NavItem[] }} NavGroup
 */

/**
 * Schools and consultancies take enquiries, not orders, and call their list "Programmes" or "Services".
 * Staff handle daily work only, so the website and product tools are hidden from them.
 * @returns {NavGroup[]}
 */
export function navGroupsFor(business, role) {
  const industry = industryFromType(business?.business_type);
  const info = industryInfo(industry);
  const school = industry === "school";

  const daily = [
    ...(isSalon(business?.business_type) ? [{ to: "/bookings", label: "Bookings", icon: CalendarClock, badge: /** @type {const} */ ("bookings"), keywords: "appointments salon times services opening hours" }] : []),
    ...(info.ordering ? [{ to: "/orders", label: "Orders", icon: ShoppingBag, badge: /** @type {const} */ ("orders"), keywords: "sales cod delivery customers" }] : []),
    { to: "/enquiries", label: "Enquiries", icon: Inbox, badge: /** @type {const} */ ("enquiries"), keywords: "messages leads admissions contact" },
    { to: "/attendance", label: "Attendance", icon: CalendarCheck, keywords: "present absent register" },
    // Schools: the staff room, class chats and private conversations with parents.
    ...(school ? [{ to: "/messages", label: "Messages", icon: MessagesSquare, badge: /** @type {const} */ ("messages"), keywords: "chat staff room class parents guardians" }] : []),
  ];
  const schoolItems = school
    ? [
        { to: "/classes", label: "Classes", icon: BookOpen, keywords: "grades sections subjects" },
        { to: "/marks", label: "Marks", icon: ClipboardCheck, keywords: "exams results report cards" },
        { to: "/notices", label: "Notices", icon: Megaphone, keywords: "announcements circular news staff room" },
        { to: "/calendar", label: "Calendar", icon: CalendarDays, keywords: "holidays exams events bs nepali patro" },
      ]
    : [];
  const account = { label: "Account", items: [{ to: "/settings", label: "Settings", icon: Settings, keywords: "password team invite profile business details" }] };
  const overview = { label: null, items: [{ to: "/dashboard", label: "Overview", icon: LayoutDashboard, keywords: "home dashboard today" }] };

  if (role === "staff") {
    return [overview, { label: "Daily work", items: daily }, ...(school ? [{ label: "School", items: schoolItems }] : []), account];
  }
  return [
    overview,
    { label: "Daily work", items: daily },
    {
      label: school ? "School" : "Business",
      items: [
        { to: "/menu", label: info.itemsNav, icon: ITEM_ICON[industry], keywords: "menu products items prices programmes services" },
        { to: "/people", label: "People", icon: Users, keywords: "staff employees students teachers" },
        ...schoolItems,
        // Fees are for the owner and admins only (staff never get this group).
        ...(school ? [{ to: "/fees", label: "Fees", icon: Wallet, keywords: "fees payments receipts bills dues tuition money" }] : []),
        // Online admission applications: owner and admins only, like fees.
        ...(school
          ? [{ to: "/admissions", label: "Admissions", icon: UserPlus, badge: /** @type {const} */ ("admissions"), keywords: "applications apply new students enrol enroll intake" }]
          : []),
      ],
    },
    {
      label: "Website",
      items: [
        { to: "/editor", label: "Website editor", icon: Palette, keywords: "design colours sections publish" },
        { to: "/ai", label: "AI builder", icon: Sparkles, keywords: "generate write website" },
        { to: "/share", label: "Share and QR", icon: QrCode, keywords: "qr code link poster" },
      ],
    },
    account,
  ];
}

/** The first four pages, for the phone's bottom bar (a "More" button opens the rest). */
export function bottomNavFor(groups) {
  return groups.flatMap((g) => g.items).filter((i) => i.to !== "/settings").slice(0, 4);
}
