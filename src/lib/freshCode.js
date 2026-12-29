// After an update, a page that was left open can ask for a file that is gone. This gets the new version instead.

const RELOADED = "nirmaan.reloaded";
const expected = new WeakSet(); // failures of downloads nobody is waiting for

/** A download ahead of time failed. That is no reason to reload the page someone is working in. */
export const ignoreFailure = (/** @type {unknown} */ error) => {
  if (error && typeof error === "object") expected.add(error);
};

/** Browsers may have kept a web page under the name of a file, for a year. Asks again for every such file. */
export async function repairFiles(/** @type {string} */ message = "") {
  const seen = [
    ...[...document.querySelectorAll('link[rel="modulepreload"], link[rel="stylesheet"]')].map((l) => /** @type {HTMLLinkElement} */ (l).href),
    ...performance.getEntriesByType("resource").map((e) => e.name),
    ...(message.match(/https?:\/\/[^\s"')]+/g) ?? []),
  ].filter((u) => u.startsWith(window.location.origin + "/assets/"));
  const all = [...new Set(seen)].map(async (url) => {
    const kept = await fetch(url, { cache: "force-cache" });
    if (!kept.ok || (kept.headers.get("Content-Type") ?? "").includes("text/html")) await fetch(url, { cache: "reload" });
  });
  await Promise.race([Promise.allSettled(all), new Promise((done) => setTimeout(done, 4000))]);
}

export async function loadAgain(/** @type {string} */ message = "") {
  await repairFiles(message);
  window.location.reload();
}

/** Loads the new version by itself, at most once a minute, so a real fault never becomes an endless reload. */
export function watchForUpdates() {
  window.addEventListener("vite:preloadError", (event) => {
    const error = /** @type {any} */ (event).payload;
    // The download's owner hears of the failure first and may say that it does not matter.
    setTimeout(() => {
      if (error && expected.has(error)) return;
      try {
        if (Date.now() - Number(sessionStorage.getItem(RELOADED)) < 60000) return;
        sessionStorage.setItem(RELOADED, String(Date.now()));
      } catch {
        return;
      }
      loadAgain(String(error?.message ?? ""));
    }, 0);
  });
}
