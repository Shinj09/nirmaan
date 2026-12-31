import { Activity, Suspense, memo, useEffect, useMemo, useRef, useState } from "react";
import { pageCode, savesData } from "../../pageCode.js";
import { localDay } from "../../lib/people.js";
import { ShellContext } from "../../contexts/ShellContext.js";
import PageGuard from "../common/PageGuard.jsx";
import PageLoading from "../common/PageLoading.jsx";

const SETTLE_MS = 3000; // how long a page may load its data before it is paused

const Page = memo(function Page({ element }) {
  return <PageGuard><Suspense fallback={<PageLoading />}>{element}</Suspense></PageGuard>;
});

/**
 * The pages of the bottom tabs. A page that was opened stays alive but paused: no timers, no requests, and it is there at
 * once when the person comes back. On phones the other tabs are prepared while it is quiet, so a swipe has no loading.
 * @param {{ pages: Record<string, any>, tabs: string[], path: string, next: string | null, context: any }} props "next" is sliding in
 */
export default function TabDeck({ pages, tabs, path, next, context }) {
  const today = localDay();
  const [warm, setWarm] = useState(/** @type {string | null} */ (null));
  const [kept, setKept] = useState({ day: today, list: /** @type {string[]} */ ([]) });
  // A page remembers its day, so paused pages from yesterday are not used again.
  const before = kept.day === today ? kept.list : kept.list.filter((p) => p === path);
  const needed = [path, next, warm].filter((p) => p !== null && !before.includes(p) && pages[p]);
  if (needed.length > 0 || kept.day !== today) setKept({ day: today, list: [...before, .../** @type {string[]} */ (needed)] });

  const known = useRef(kept.list);
  useEffect(() => { known.current = kept.list; }, [kept]);
  const names = tabs.join(" ");
  const ready = Boolean(context.business);
  useEffect(() => {
    if (!ready || window.innerWidth >= 1024 || savesData()) return;
    let stopped = false;
    let timer = /** @type {any} */ (0);
    const wait = (/** @type {number} */ ms) => new Promise((done) => { timer = setTimeout(done, ms); });
    (async () => {
      await wait(1200);
      for (const tab of names.split(" ")) {
        if (stopped) return;
        if (known.current.includes(tab)) continue;
        // Code first: a failed download must not show in a page that nobody opened.
        const ok = await /** @type {any} */ (pageCode)[tab]?.().then(() => true, () => false);
        if (stopped) return;
        if (!ok) continue;
        setWarm(tab);
        await wait(SETTLE_MS);
      }
      if (!stopped) setWarm(null);
    })();
    return () => { stopped = true; clearTimeout(timer); setWarm(null); };
  }, [ready, names, path]);

  const open = useMemo(() => ({ ...context, shown: true }), [context]);
  const waiting = useMemo(() => ({ ...context, shown: false }), [context]);

  return kept.list.filter((p) => tabs.includes(p)).map((p) => {
    const place = p === path ? "now" : p === next ? "in" : "off";
    return (
      <div key={p} data-page={place} inert={place !== "now"} className={place === "in" ? "absolute inset-x-0 top-0" : place === "off" ? "hidden" : ""}>
        <Activity mode={place === "off" && p !== warm ? "hidden" : "visible"}>
          <ShellContext.Provider value={place === "now" ? open : waiting}>
            <Page element={pages[p]} />
          </ShellContext.Provider>
        </Activity>
      </div>
    );
  });
}
