import { useEffect, useState } from "react";
import { BellRing, Camera, Check, MapPin } from "lucide-react";
import Button from "../ui/Button.jsx";
import Modal from "../ui/Modal.jsx";
import { openedAsApp } from "../../lib/install.js";
import { alertStatus, turnOnAlerts } from "../../lib/pushAlerts.js";

const DONE = "nirmaan.phoneSetup";
const wasDone = () => { try { return localStorage.getItem(DONE) === "1"; } catch { return true; } };
const markDone = () => { try { localStorage.setItem(DONE, "1"); } catch { /* asked again next time */ } };

/** @returns {Promise<"on" | "off" | "blocked">} */
async function placeStatus() {
  const answer = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
  return answer?.state === "granted" ? "on" : answer?.state === "denied" ? "blocked" : "off";
}

function Row({ icon: Icon, title, text, state, note, onAllow }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest-900 text-white"><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-slate-600">{text}</p>
        {note && <p role="alert" className="mt-1 text-xs text-red-600">{note}</p>}
      </div>
      {state === "on" && <span className="inline-flex items-center gap-1 text-sm font-semibold text-forest-700"><Check className="h-4 w-4" aria-hidden="true" /> On</span>}
      {(state === "off" || state === "busy") && <Button size="md" variant="secondary" loading={state === "busy"} aria-label={"Allow " + title.toLowerCase()} onClick={onAllow}>Allow</Button>}
      {state === "blocked" && <span className="text-xs text-slate-600">Blocked</span>}
    </li>
  );
}

/**
 * Shown once, the first time the installed app is opened. Each "Allow" opens the phone's own question: a website may
 * ask only after a tap, and only what NIRMAAN really uses is listed.
 * @param {{ businessId: string, canSetPlace: boolean }} props
 */
export default function PhoneSetup({ businessId, canSetPlace }) {
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState("off");
  const [place, setPlace] = useState("off");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!openedAsApp() || wasDone()) return;
    let alive = true;
    Promise.all([alertStatus(businessId).catch(() => "off"), placeStatus()]).then(([a, p]) => {
      if (!alive) return;
      setAlerts(a);
      setPlace(p);
      // Nothing left to ask: do not show an empty question.
      if (a === "off" || (canSetPlace && p === "off")) setOpen(true);
      else markDone();
    });
    return () => { alive = false; };
  }, [businessId, canSetPlace]);

  const close = () => { markDone(); setOpen(false); };

  async function allowAlerts() {
    setAlerts("busy");
    setNote("");
    const res = await turnOnAlerts(businessId).catch(() => ({ ok: false, error: "Could not turn on alerts. Please try again." }));
    setAlerts(res.ok ? "on" : await alertStatus(businessId).catch(() => "off"));
    if (!res.ok) setNote(res.error);
  }

  function allowPlace() {
    setPlace("busy");
    // Only the permission is wanted here: the answer is not read, kept or sent.
    navigator.geolocation.getCurrentPosition(() => setPlace("on"), async () => setPlace(await placeStatus()), { timeout: 15000, maximumAge: Infinity });
  }

  if (!open) return null;
  return (
    <Modal title="Set up this phone" onClose={close}>
      <p className="text-sm text-slate-600">Allow what you want to use. You can change it later in your phone's settings.</p>
      <ul className="my-2 divide-y divide-sage-200">
        {alerts !== "unsupported" && <Row icon={BellRing} title="Alerts" text="Know about new orders, enquiries and bookings, even when the app is closed." state={alerts} note={note} onAllow={allowAlerts} />}
        {canSetPlace && "geolocation" in navigator && <Row icon={MapPin} title="Location" text="Only to put your business on the map of your website, when you tap the button for it." state={place} note="" onAllow={allowPlace} />}
        <Row icon={Camera} title="Camera and photos" text="Nothing to allow now. Your phone asks when you add a photo." state="none" note="" onAllow={undefined} />
      </ul>
      <Button className="w-full" onClick={close}>Done</Button>
    </Modal>
  );
}
