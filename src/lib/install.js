// Helps a person put NIRMAAN on their phone like an app, from the /install link.
// Android can show a real install window. iPhone never lets a website do that, so there we show the steps.

/**
 * What kind of device and browser this is.
 * "inapp" means the small browser inside Facebook, Messenger, Instagram and similar, which cannot install apps.
 * @param {string} ua the browser's user agent text
 * @param {number} [touchPoints] iPads say they are a Mac, but a Mac has no touch screen
 * @returns {{ system: "ios" | "android" | "computer", inapp: boolean }}
 */
export function deviceKind(ua, touchPoints = 0) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const system = ios ? "ios" : /Android/.test(ua) ? "android" : "computer";
  const inapp = /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|BytedanceWebview|Viber|Line\//i.test(ua) || (system === "android" && /; wv\)/.test(ua));
  return { system, inapp };
}

/** True when NIRMAAN was opened from its own icon, not in a browser tab. */
export function openedAsApp() {
  return window.matchMedia?.("(display-mode: standalone)").matches === true || /** @type {any} */ (navigator).standalone === true;
}

/** Android link that opens a page of this website in Chrome, from inside another app. @param {string} url */
export function chromeLink(url) {
  return "intent://" + url.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;end";
}

// index.html keeps the browser's install offer in window.installOffer: it can arrive before this code has loaded.
/** @returns {any} */
export const installOffer = () => /** @type {any} */ (window).installOffer || null;

/** Tells `onChange` when the offer arrives or the app was installed. Returns the clean-up. @param {(installed: boolean) => void} onChange */
export function watchInstall(onChange) {
  const offered = () => onChange(false);
  const installed = () => onChange(true);
  window.addEventListener("installoffer", offered);
  window.addEventListener("appinstalled", installed);
  return () => {
    window.removeEventListener("installoffer", offered);
    window.removeEventListener("appinstalled", installed);
  };
}

/** Opens the browser's install window. An offer works only once. @returns {Promise<boolean>} true when the person agreed */
export async function askToInstall() {
  const offer = installOffer();
  if (!offer) return false;
  /** @type {any} */ (window).installOffer = null;
  const result = await offer.prompt();
  return (result?.outcome ?? (await offer.userChoice)?.outcome) === "accepted";
}

const LATER = "nirmaan.installLater";
const PAUSE = 14 * 24 * 60 * 60 * 1000;

/** True on a phone that does not run the installed app and did not say "Not now" in the last two weeks. */
export function installWanted() {
  if (deviceKind(navigator.userAgent, navigator.maxTouchPoints).system === "computer" || openedAsApp()) return false;
  try {
    return Date.now() - Number(localStorage.getItem(LATER)) > PAUSE;
  } catch {
    return false;
  }
}

export function laterInstall() {
  try {
    localStorage.setItem(LATER, String(Date.now()));
  } catch {
    // Without storage the card is not shown at all.
  }
}

/**
 * Cloudflare makes a test copy of the app for every pull request, at name-nirmaan.account.workers.dev.
 * @param {string} host @returns {string} the address of the real app, or "" when this is the real app
 */
export function realAddress(host) {
  const found = /^[a-z0-9-]+-(nirmaan\.[^.]+\.workers\.dev)$/.exec(host);
  return found ? "https://" + found[1] : "";
}
