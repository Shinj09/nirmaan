import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import Button from "../ui/Button.jsx";
import { LogoMark } from "../ui/Logo.jsx";
import { loadAgain } from "../../lib/freshCode.js";
import { askToInstall, deviceKind, installOffer, installWanted, laterInstall, realAddress, watchInstall } from "../../lib/install.js";
import { watchVersion } from "../../lib/newVersion.js";

const NO_BAR = /^\/($|login|register|forgot-password|reset-password|privacy|join|family|delete-account|editor|install)/; // pages without the bottom bar
const PLACES = ["/", "/dashboard"]; // Never over a form someone is filling in.

function Card({ label, icon, title, text, children }) {
  const { pathname } = useLocation();
  return (
    <section aria-label={label} role="status" data-raised={NO_BAR.test(pathname) ? "no" : "yes"}
      className="app-prompt light-zone fixed inset-x-3 z-[54] mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-2xl bg-forest-900 p-3 text-white shadow-2xl ring-1 ring-white/15">
      {icon}
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-white/80">{text}</p>
      </div>
      <div className="ml-auto flex items-center gap-1">{children}</div>
    </section>
  );
}

const later = "min-h-11 rounded-xl px-3 text-sm text-white/85 hover:bg-white/10";

/** One small card at the bottom: "a new version is ready", or on a phone "install the app". Never both. */
export default function AppPrompts() {
  const { pathname } = useLocation();
  const [update, setUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const again = useRef(/** @type {any} */ (null));
  const [install, setInstall] = useState(installWanted);
  const [direct, setDirect] = useState(() => Boolean(installOffer()));

  useEffect(() => {
    const stop = watchVersion(() => setUpdate(true));
    return () => { stop(); clearTimeout(again.current); };
  }, []);
  // "Later" is not "never": an installed app can stay open for days.
  const putOff = () => {
    setUpdate(false);
    again.current = setTimeout(() => setUpdate(true), 60 * 60000);
  };
  useEffect(() => watchInstall((installed) => (installed ? setInstall(false) : setDirect(true))), []);

  const real = realAddress(window.location.hostname);
  if (real) {
    return (
      <Card label="Test copy" title="This is a test copy" text="It is never updated, and logging in may not work here."
        icon={<ExternalLink className="ml-1 h-6 w-6 shrink-0 text-amber-400" aria-hidden="true" />}>
        <a href={real + "/login"} className="inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-4 text-sm font-semibold text-forest-950 hover:bg-amber-400">Open NIRMAAN</a>
      </Card>
    );
  }
  if (update) {
    return (
      <Card label="Update" title="A new version is ready" text="Save what you are writing first. It takes a second."
        icon={<RefreshCw className={"ml-1 h-6 w-6 shrink-0 text-amber-400" + (busy ? " animate-spin" : "")} aria-hidden="true" />}>
        <button type="button" className={later} onClick={putOff}>Later</button>
        <Button variant="accent" disabled={busy} onClick={() => { setBusy(true); loadAgain(); }}>{busy ? "Updating..." : "Update"}</Button>
      </Card>
    );
  }
  if (!install || !PLACES.includes(pathname)) return null;

  const notNow = () => { laterInstall(); setInstall(false); };
  async function add() {
    const agreed = await askToInstall().catch(() => false);
    if (!agreed) laterInstall();
    setInstall(false);
  }
  const { inapp } = deviceKind(navigator.userAgent, navigator.maxTouchPoints);
  return (
    <Card label="Install the app" title="Install NIRMAAN" text="Opens like an app, with alerts. Free, no store needed."
      icon={<LogoMark className="ml-1 h-7" />}>
      <button type="button" className={later} onClick={notNow}>Not now</button>
      {direct && !inapp
        ? <Button variant="accent" onClick={add}><Download className="h-4 w-4" aria-hidden="true" /> Install</Button>
        : <Link to="/install" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-forest-950 hover:bg-amber-400"><Download className="h-4 w-4" aria-hidden="true" /> Install</Link>}
    </Card>
  );
}
