import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BellRing, BellOff } from "lucide-react";
import Button from "../ui/Button.jsx";
import { alertStatus, turnOffAlerts, turnOnAlerts } from "../../lib/pushAlerts.js";

const IOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

// "Alerts on this device": a phone or computer notification for the team (new enquiries, orders and booking requests,
// and a salon's evening reminder) or, on the family page, for a parent (school fee reminders),
// even when NIRMAAN is closed. Each device is turned on separately.
const TEAM = {
  off: "Get a notification on this phone or computer for every new enquiry, order or booking request, even when NIRMAAN is closed.",
  on: "This device gets a notification for every new enquiry, order or booking request.",
};
const PARENT = {
  off: "Get a reminder on this phone before school fees are due and when they are late, if your child's school sends them.",
  on: "This device gets fee reminders, if your child's school sends them.",
};

/** @param {{ businessId: string, parent?: boolean }} props */
export default function AlertsCard({ businessId, parent = false }) {
  const words = parent ? PARENT : TEAM;
  const [status, setStatus] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let alive = true;
    alertStatus(businessId)
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus("off"));
    return () => {
      alive = false;
    };
  }, [businessId]);

  async function on() {
    setBusy(true);
    setNote("");
    const res = await turnOnAlerts(businessId).catch(() => ({ ok: false, error: "Could not turn on alerts. Please try again." }));
    setBusy(false);
    if (res.ok) setStatus("on");
    else setNote(res.error);
  }

  async function off() {
    setBusy(true);
    await turnOffAlerts(businessId).catch(() => {});
    setBusy(false);
    setStatus("off");
  }

  if (status === "loading") return null;
  const isOn = status === "on";

  let text = isOn ? words.on : words.off;
  if (status === "blocked") text = "Notifications are blocked for this site. Allow them in your browser's site settings, then reload.";
  if (status === "unsupported")
    text = IOS
      ? "On iPhone, install NIRMAAN first, then open it from its icon to turn on alerts."
      : "This browser cannot show notifications. Try Chrome on your phone or computer.";

  return (
    <section className="glass-card flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl p-4 sm:p-5" aria-label="Alerts on this device">
      <span className={"flex h-10 w-10 items-center justify-center rounded-xl " + (isOn ? "bg-forest-900 text-white" : "bg-slate-100 text-slate-600")}>
        {isOn ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
      </span>
      <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
        <p className="font-semibold">{isOn ? "Alerts are on" : "Alerts on this device"}</p>
        <p className="text-sm text-slate-600">{text}</p>
        {status === "unsupported" && IOS && <Link to="/install" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline">Show me how to install it</Link>}
        {note && <p className="mt-1 text-sm text-red-700" role="alert">{note}</p>}
      </div>
      {status === "off" && (
        <Button size="sm" className="max-sm:min-h-11 max-sm:w-full" onClick={on} loading={busy}>
          Turn on alerts
        </Button>
      )}
      {isOn && (
        <Button size="sm" className="max-sm:min-h-11 max-sm:w-full" variant="secondary" onClick={off} loading={busy}>
          Turn off
        </Button>
      )}
    </section>
  );
}
