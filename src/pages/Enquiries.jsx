import { useCallback, useEffect, useState } from "react";
import { unlessSame } from "../lib/same.js";
import { useShell } from "../contexts/ShellContext.js";
import { AnimatePresence, motion } from "motion/react";
import { Inbox, Mail, MessageCircle, Phone } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { EMAIL_RE } from "../components/builder/siteLook.js";
import AlertsCard from "../components/app/AlertsCard.jsx";

// Messages sent from the website's enquiry form. Visitors write them through submit_enquiry();
// here the owner reads them and changes only the status.

const KIND_LABEL = { enquiry: "Enquiry", admission: "Admission", consultation: "Consultation" };
const STATUS = {
  new: { label: "New", style: "bg-amber-100 text-amber-800" },
  contacted: { label: "Contacted", style: "bg-blue-100 text-blue-800" },
  closed: { label: "Closed", style: "bg-slate-200 text-slate-600" },
};
const FILTERS = [
  { id: "open", label: "To do" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All" },
];

const when = (iso) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Turns 98XXXXXXXX into 97798XXXXXXXX for WhatsApp; other numbers keep their digits.
function waNumber(phone) {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 && d.startsWith("9") ? "977" + d : d;
}

export default function Enquiries() {
  const { business, ready } = useShell();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("open");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (id) => {
    const { data, error } = await supabase
      .from("enquiries")
      .select("id, kind, name, phone, email, subject, message, preferred_time, status, created_at")
      .eq("business_id", id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) setMessage("Could not load enquiries. " + error.message);
    else {
      setItems(unlessSame(data));
      setMessage("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!business) return;
    load(business.id);
    const timer = setInterval(() => load(business.id), 30000);
    return () => clearInterval(timer);
  }, [business, load]);

  async function setStatus(item, status) {
    setBusyId(item.id);
    const { error } = await supabase
      .from("enquiries")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", item.id);
    setBusyId(null);
    if (error) return setMessage("Could not update. " + error.message);
    setItems((list) => list.map((x) => (x.id === item.id ? { ...x, status } : x)));
  }

  if (!ready || (business && loading)) return <p className="p-6 text-sm text-slate-600">Loading...</p>;
  if (!business) return <p className="p-6 text-sm text-slate-600">Create your business first on the Overview page.</p>;

  const shown = items.filter((x) => (filter === "all" ? true : filter === "closed" ? x.status === "closed" : x.status !== "closed"));
  const newCount = items.filter((x) => x.status === "new").length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Enquiries</h1>
          <p className="text-sm text-slate-600">
            Messages from the form on your website. {newCount > 0 ? newCount + " new." : "You are all caught up."}
          </p>
        </div>
        <div className="glass flex rounded-xl p-1 text-sm" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={"relative rounded-lg px-3 py-1.5 font-medium " + (filter === f.id ? "text-white" : "text-slate-700")}
            >
              {filter === f.id && <motion.span layoutId="enq-filter" className="absolute inset-0 rounded-lg bg-forest-900" />}
              <span className="relative">{f.label}</span>
            </button>
          ))}
        </div>
      </header>

      <AlertsCard businessId={business.id} />

      {message && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</p>}

      {shown.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center">
          <Inbox className="mx-auto h-10 w-10 text-forest-700" />
          <p className="mt-3 font-semibold">No enquiries here yet</p>
          <p className="mt-1 text-sm text-slate-600">
            Add an enquiry form to your website in the Website editor, then share your link.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {shown.map((x) => (
              <motion.li
                key={x.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="glass-card rounded-2xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {x.name}
                      <span className="ml-2 text-xs font-normal text-slate-500">{when(x.created_at)}</span>
                    </p>
                    <p className="text-sm text-slate-600">
                      {KIND_LABEL[x.kind]}
                      {x.subject && " · " + x.subject}
                      {x.preferred_time && " · call " + x.preferred_time}
                    </p>
                  </div>
                  <span className={"rounded-full px-2.5 py-0.5 text-xs font-semibold " + STATUS[x.status].style}>
                    {STATUS[x.status].label}
                  </span>
                </div>
                {x.message && <p className="mt-3 whitespace-pre-line text-sm text-slate-800">{x.message}</p>}
                <div className="mt-4 flex flex-wrap gap-2 text-sm">
                  <a href={"tel:" + x.phone.replace(/[^0-9+]/g, "")} className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 font-medium hover:bg-slate-50">
                    <Phone className="h-4 w-4" /> {x.phone}
                  </a>
                  <a
                    href={"https://wa.me/" + waNumber(x.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 font-medium hover:bg-slate-50"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                  {EMAIL_RE.test(x.email) && (
                    <a href={"mailto:" + x.email} className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 font-medium hover:bg-slate-50">
                      <Mail className="h-4 w-4" /> {x.email}
                    </a>
                  )}
                  <span className="flex-1" />
                  {x.status === "new" && (
                    <button disabled={busyId === x.id} onClick={() => setStatus(x, "contacted")} className="rounded-full bg-forest-900 px-4 py-1.5 font-semibold text-white disabled:opacity-50">
                      Mark contacted
                    </button>
                  )}
                  {x.status !== "closed" ? (
                    <button disabled={busyId === x.id} onClick={() => setStatus(x, "closed")} className="rounded-full border px-4 py-1.5 font-medium disabled:opacity-50">
                      Close
                    </button>
                  ) : (
                    <button disabled={busyId === x.id} onClick={() => setStatus(x, "new")} className="rounded-full border px-4 py-1.5 font-medium disabled:opacity-50">
                      Reopen
                    </button>
                  )}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
