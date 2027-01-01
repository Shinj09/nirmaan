// Finds out whether a newer NIRMAAN is online. Every build gives its main files new names, and the home page
// lists them: other names than the ones running here mean there was an update.

/** The main script and style files that a page of ours asks for. @param {string} html */
export function mainFiles(html) {
  const page = new DOMParser().parseFromString(html, "text/html");
  return [...page.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]')]
    .map((el) => el.getAttribute("src") ?? el.getAttribute("href") ?? "")
    .filter((path) => path.startsWith("/assets/"));
}

/** @returns {Promise<boolean>} false also when it cannot tell, for example without a connection */
export async function updateIsReady() {
  const running = mainFiles(document.documentElement.outerHTML);
  if (!running.length) return false; // the developer's own server has no such files
  try {
    const answer = await fetch("/", { cache: "no-store" });
    if (!answer.ok) return false;
    const online = mainFiles(await answer.text());
    return online.length > 0 && online.some((file) => !running.includes(file));
  } catch {
    return false;
  }
}

/** Looks now, whenever the app is opened again, and now and then while it stays open. Returns the clean-up.
 * @param {() => void} onReady @param {number} [every] */
export function watchVersion(onReady, every = 10 * 60000) {
  let last = 0;
  let stopped = false;
  async function look() {
    // Not more than once a minute, however often someone changes between apps.
    if (stopped || document.hidden || Date.now() - last < 60000) return;
    last = Date.now();
    if ((await updateIsReady()) && !stopped) {
      stop();
      onReady();
    }
  }
  const timer = setInterval(look, every);
  document.addEventListener("visibilitychange", look);
  function stop() {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", look);
  }
  look();
  return stop;
}
