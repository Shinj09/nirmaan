import { ignoreFailure } from "./lib/freshCode.js";

// The code of every dashboard page, by address. Each page is its own download.
export const pageCode = {
  "/dashboard": () => import("./pages/Dashboard.jsx"),
  "/settings": () => import("./pages/Settings.jsx"),
  "/ai": () => import("./pages/AiBuilder.jsx"),
  "/editor": () => import("./pages/Editor.jsx"),
  "/menu": () => import("./pages/Menu.jsx"),
  "/people": () => import("./pages/People.jsx"),
  "/attendance": () => import("./pages/Attendance.jsx"),
  "/classes": () => import("./pages/Classes.jsx"),
  "/marks": () => import("./pages/Marks.jsx"),
  "/notices": () => import("./pages/Notices.jsx"),
  "/calendar": () => import("./pages/SchoolCalendar.jsx"),
  "/orders": () => import("./pages/Orders.jsx"),
  "/payments": () => import("./pages/Payments.jsx"),
  "/bookings": () => import("./pages/Bookings.jsx"),
  "/customers": () => import("./pages/Customers.jsx"),
  "/enquiries": () => import("./pages/Enquiries.jsx"),
  "/preview": () => import("./pages/Preview.jsx"),
  "/share": () => import("./pages/Share.jsx"),
  "/messages": () => import("./pages/Messages.jsx"),
  "/sales": () => import("./pages/Sales.jsx"),
  "/analytics": () => import("./pages/Analytics.jsx"),
  "/fees": () => import("./pages/Fees.jsx"),
  "/admissions": () => import("./pages/Admissions.jsx"),
};

/** True when the phone saves data or the connection is very slow: then nothing is prepared ahead. */
export function savesData() {
  const net = /** @type {any} */ (navigator).connection;
  return Boolean(net?.saveData || /2g/.test(net?.effectiveType ?? ""));
}

/**
 * Download the pages in this person's menu while the dashboard is quiet, one at a time, so a tap opens them at once.
 * Skipped when the phone saves data or the connection is very slow. Returns a function that stops it.
 * @param {string[]} paths
 */
export function warmPages(paths, code = /** @type {Record<string, () => Promise<any>>} */ (pageCode)) {
  if (savesData()) return () => {};
  let stopped = false;
  const timer = setTimeout(async () => {
    for (const path of paths) {
      if (stopped) return;
      // A failed download is no problem: the page asks again when it is opened.
      await code[path]?.().catch(ignoreFailure);
    }
  }, 1500);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
