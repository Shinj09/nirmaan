/**
 * Whether a tab's page is the one on the screen. Pages beside it stay alive and drawn, so that a swipe has nothing to
 * prepare, but they ask the server for nothing. A small store instead of a prop, so arriving does not draw the page again.
 */
export function createShown(shown = true) {
  const listeners = new Set(/** @type {(() => void)[]} */ ([]));
  const get = () => shown;
  const subscribe = (/** @type {() => void} */ fn) => {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  };

  return {
    get,
    subscribe,
    set(/** @type {boolean} */ next) {
      if (next === shown) return;
      shown = next;
      for (const fn of [...listeners]) fn();
    },
    /**
     * For a page's effect: reads again when the person comes to the page or back to the app, and every `ms` while it is open.
     * @param {() => any} read
     * @param {number} [ms]
     * @returns {() => void} stops it
     */
    whileShown(read, ms) {
      let last = Date.now(); // the page reads once by itself when it starts
      let arriving = /** @type {any} */ (0);
      let timer = /** @type {any} */ (0);
      const now = () => { last = Date.now(); read(); };
      const turn = () => {
        clearTimeout(arriving);
        clearInterval(timer);
        if (!shown) return;
        if (ms) timer = setInterval(now, ms);
        // After the slide has come to rest, and not when it was read a moment ago.
        if (Date.now() - last > FRESH_MS) arriving = setTimeout(now, SETTLE_MS);
      };
      const onVisible = () => { if (shown && document.visibilityState === "visible") now(); };
      turn();
      const stop = subscribe(turn);
      document.addEventListener("visibilitychange", onVisible);
      return () => {
        stop();
        clearTimeout(arriving);
        clearInterval(timer);
        document.removeEventListener("visibilitychange", onVisible);
      };
    },
  };
}
const FRESH_MS = 4000;
const SETTLE_MS = 400;
