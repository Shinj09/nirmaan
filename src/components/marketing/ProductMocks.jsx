import { motion } from "motion/react";
import { BellRing } from "lucide-react";
import { LogoMark } from "../ui/Logo.jsx";

// Pictures of the product for the homepage. Everything in them is SAMPLE data, and the page says so
// under each one. They are decorative (aria-hidden) and have no buttons, so nothing looks clickable.

export function SiteMock() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <motion.div
        className="overflow-hidden rounded-3xl border border-white/10 bg-white text-slate-900 shadow-2xl"
        aria-hidden="true"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="flex items-center gap-1.5 border-b bg-slate-50 px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-green-300" />
          <span className="ml-2 text-[10px] text-slate-500">your-business</span>
        </div>
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span className="text-sm font-bold text-amber-800">Sample Cafe</span>
          <span className="text-[10px] text-slate-500">About · Menu · Contact</span>
        </div>
        <div className="space-y-2 bg-forest-800 px-4 py-8 text-center text-white">
          <p className="text-lg font-bold">Fresh momo, every day</p>
          <p className="text-xs opacity-90">Find us in Ratnanagar</p>
          <span className="inline-block rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-black">Order on WhatsApp</span>
        </div>
        <div className="space-y-2 bg-slate-50 p-4">
          {[["Chicken Momo", "Rs. 180"], ["Masala Tea", "Rs. 50"]].map(([n, p]) => (
            <div key={n} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 text-sm">
              <span>{n}</span>
              <span className="font-bold text-amber-700">{p}</span>
            </div>
          ))}
          <div className="rounded-full bg-forest-900 py-2 text-center text-xs font-semibold text-white">View cart · 2 items · Rs. 230</div>
        </div>
      </motion.div>

      <motion.div
        className="absolute -left-4 -top-7 hidden items-center gap-3 rounded-2xl border border-sage-200 bg-white px-4 py-3 text-slate-900 shadow-xl sm:flex lg:-left-12"
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.9, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        aria-hidden="true"
      >
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-700"><BellRing className="h-5 w-5" /></span>
        <span>
          <span className="block text-xs font-semibold">New order #1042</span>
          <span className="block text-[11px] text-slate-500">2 items · Rs. 360 · Paid</span>
        </span>
      </motion.div>

      <motion.span
        className="absolute -right-3 top-28 hidden rounded-full bg-green-700 px-3 py-1.5 text-xs font-semibold text-white shadow-lg sm:block lg:-right-8"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.2, type: "spring", stiffness: 260, damping: 16 }}
        aria-hidden="true"
      >
        Published
      </motion.span>
    </div>
  );
}

export function DashMock() {
  const bars = [30, 55, 40, 70, 62, 90, 75];
  return (
    <div className="overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-xl" aria-hidden="true">
      <div className="flex">
        <div className="hidden w-36 shrink-0 bg-forest-900 p-4 text-sage-200 sm:block">
          <LogoMark className="mb-4 h-5" />
          {["Overview", "Orders", "Menu", "Website", "Enquiries"].map((t, i) => (
            <p key={t} className={"mb-1 rounded-lg px-3 py-1.5 text-xs " + (i === 1 ? "bg-amber-500 font-semibold text-forest-950" : "")}>{t}</p>
          ))}
        </div>
        <div className="min-w-0 flex-1 space-y-4 bg-cream p-5">
          <div className="grid grid-cols-3 gap-3">
            {[["Orders today", "24"], ["Waiting", "3"], ["Sales", "Rs. 8,950"]].map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-sage-200 bg-white p-3">
                <p className="text-[10px] text-slate-500">{l}</p>
                <p className="truncate text-base font-bold sm:text-lg">{v}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-sage-200 bg-white p-4">
            <p className="mb-3 text-xs font-semibold">Orders, last 7 days</p>
            <div className="flex h-24 items-end gap-2">
              {bars.map((h, i) => (
                <motion.div
                  key={i}
                  className={"flex-1 rounded-t-lg " + (i === 5 ? "bg-amber-500" : "bg-sage-300")}
                  initial={{ height: 0 }}
                  whileInView={{ height: h + "%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SchoolMock() {
  const rows = [["Aarav", true], ["Sita", true], ["Bikash", false], ["Pooja", true]];
  const marks = [["English", "A"], ["Maths", "A+"], ["Science", "B+"], ["Nepali", "A"]];
  return (
    <div className="grid gap-4 sm:grid-cols-5" aria-hidden="true">
      <div className="space-y-2.5 rounded-3xl border border-sage-200 bg-white p-5 shadow-xl sm:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Class 5 · Attendance today</p>
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-semibold text-green-800">28 of 30 present</span>
        </div>
        {rows.map(([name, here]) => (
          <div key={String(name)} className="flex items-center justify-between rounded-xl border border-sage-200 px-3 py-2 text-sm">
            <span>{name}</span>
            <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-semibold " + (here ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800")}>
              {here ? "Present" : "Absent"}
            </span>
          </div>
        ))}
      </div>
      <div className="space-y-2.5 rounded-3xl bg-forest-900 p-5 text-white shadow-xl sm:col-span-2">
        <p className="text-xs font-semibold text-amber-300">Report card · First term</p>
        {marks.map(([subject, grade]) => (
          <div key={subject} className="flex items-center justify-between border-b border-white/10 pb-2 text-sm last:border-0">
            <span className="text-slate-300">{subject}</span>
            <span className="font-bold">{grade}</span>
          </div>
        ))}
        <p className="pt-1 text-[11px] text-slate-300">Parents see this for their own child.</p>
      </div>
    </div>
  );
}

export function EnquiryMock() {
  const rows = [
    ["Study in Australia", "Free consultation", "New", "bg-amber-100 text-amber-900"],
    ["Visa documents", "Free consultation", "Contacted", "bg-sky-100 text-sky-900"],
    ["Office hours on Saturday", "Enquiry", "Closed", "bg-slate-100 text-slate-700"],
  ];
  return (
    <div className="overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-xl" aria-hidden="true">
      <div className="flex items-center justify-between border-b border-sage-200 px-5 py-3">
        <p className="text-sm font-semibold">Enquiries</p>
        <span className="flex items-center gap-1.5 text-xs text-slate-600">
          <BellRing className="h-3.5 w-3.5 text-amber-600" /> 1 new
        </span>
      </div>
      <div className="divide-y divide-sage-200">
        {rows.map(([subject, kind, status, tone]) => (
          <div key={subject} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{subject}</p>
              <p className="text-xs text-slate-500">{kind}</p>
            </div>
            <span className={"shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold " + tone}>{status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
