import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Download, EllipsisVertical, ExternalLink, Share, SquarePlus } from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import Button from "../components/ui/Button.jsx";
import { askToInstall, chromeLink, deviceKind, installOffer, openedAsApp, watchInstall } from "../lib/install.js";

const bigLink = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-900 px-6 font-semibold text-white hover:bg-forest-800";

function Steps({ steps }) {
  return (
    <ol className="space-y-3">
      {steps.map(({ icon: Icon, text }, i) => (
        <li key={i} className="glass-card flex items-center gap-3 rounded-2xl p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-white"><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <span className="text-sm text-slate-700"><b>{i + 1}.</b> {text}</span>
        </li>
      ))}
    </ol>
  );
}

function CopyLink({ label = "Copy the link" }) {
  const [state, setState] = useState("");
  const link = window.location.origin + "/install";
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className="space-y-2">
      <Button variant="secondary" className="w-full" onClick={copy}>
        {state === "copied" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {state === "copied" ? "Copied" : label}
      </Button>
      <p className="select-all break-all text-center text-xs text-slate-600">{link}</p>
      {state === "failed" && <p role="alert" className="text-sm text-red-600">Could not copy. Press and hold the link above to copy it.</p>}
    </div>
  );
}

// The one link to give to a business: it shows the shortest way to install NIRMAAN on whatever phone opens it.
export default function Install() {
  const [{ system, inapp }] = useState(() => deviceKind(navigator.userAgent, navigator.maxTouchPoints));
  const [asApp] = useState(openedAsApp);
  const [ready, setReady] = useState(() => Boolean(installOffer()));
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const before = document.title;
    document.title = "Install NIRMAAN";
    const stop = watchInstall((done) => (done ? setInstalled(true) : setReady(true)));
    return () => {
      document.title = before;
      stop();
    };
  }, []);

  async function install() {
    const agreed = await askToInstall().catch(() => false);
    setReady(false);
    if (agreed) setInstalled(true);
  }

  let subtitle = "Free, and it takes a few seconds. You do not need the Play Store or App Store.";
  let body;
  if (asApp) {
    subtitle = "You are using the app now.";
    body = <Link to="/dashboard" className={bigLink}>Open my dashboard</Link>;
  } else if (installed) {
    subtitle = "";
    body = <p role="status" className="text-sm text-slate-700">Installing. In a moment, look for the <b>NIRMAAN</b> icon on your home screen or in your list of apps, and open it from there.</p>;
  } else if (inapp) {
    subtitle = "This link opened inside another app, which cannot install anything.";
    body = (
      <div className="space-y-4">
        {system === "android" && <a href={chromeLink(window.location.origin + "/install")} className={bigLink}><ExternalLink className="h-5 w-5" /> Open in Chrome</a>}
        <p className="text-sm text-slate-700">{system === "android" ? "If nothing happens, copy the link and paste it into Chrome." : "Copy the link, then paste it into Safari."}</p>
        <CopyLink />
      </div>
    );
  } else if (system === "ios") {
    body = (
      <div className="space-y-4">
        <Steps steps={[
          { icon: Share, text: <>Tap the <b>Share</b> button of your browser. If you cannot see it, tap the three dots first.</> },
          { icon: SquarePlus, text: <>Scroll down and tap <b>Add to Home Screen</b>.</> },
          { icon: Check, text: <>Tap <b>Add</b>, then open NIRMAAN from its new icon.</> },
        ]} />
        <p className="text-xs text-slate-600">iPhone asks for these taps for every app that is not from the App Store. Log in once more inside the app. Phone alerts also work only from there.</p>
      </div>
    );
  } else if (ready) {
    body = <Button size="lg" className="w-full" onClick={install}><Download className="h-5 w-5" /> Install NIRMAAN</Button>;
  } else if (system === "android") {
    body = (
      <div className="space-y-4">
        <Steps steps={[
          { icon: EllipsisVertical, text: <>Tap the <b>menu</b> of your browser.</> },
          { icon: Download, text: <>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</> },
        ]} />
        <p className="text-xs text-slate-600">Already installed? Look for the NIRMAAN icon. If you cannot find these choices, open this link in Chrome.</p>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <p className="text-sm text-slate-700">NIRMAAN works best on your phone. Send yourself this link and open it there.</p>
        <CopyLink />
      </div>
    );
  }

  return (
    <AuthLayout
      title={asApp ? "NIRMAAN is installed" : installed ? "Almost done" : "Get NIRMAAN on your phone"}
      subtitle={subtitle}
      footer={asApp ? null : <>Or <Link to="/login" className="font-semibold text-forest-700 hover:underline">log in</Link> here in the browser.</>}
    >
      {body}
    </AuthLayout>
  );
}
