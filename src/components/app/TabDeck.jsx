import { Activity, Suspense, memo, startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { pageCode, savesData } from "../../pageCode.js";
import { localDay } from "../../lib/people.js";
import { createShown } from "../../lib/shown.js";
import { ShellContext, ShownContext } from "../../contexts/ShellContext.js";
import PageGuard from "../common/PageGuard.jsx";
import { PageSkeleton } from "../ui/Skeleton.jsx";

// Pages that ask the server for nothing while they wait (useWhileShown). Any other tab is paused when it is left.
const QUIET = new Set(["/dashboard", "/orders", "/payments", "/enquiries", "/bookings", "/attendance", "/messages", "/sales"]);
const PHONE = "(max-width: 1023.98px)";

const Page = memo(function Page({ element }) {
  return <PageGuard><Suspense fallback={<PageSkeleton />}>{element}</Suspense></PageGuard>;
});

function Tab({ path, place, context, element }) {
  const [shown] = useState(() => createShown(place === "now"));
  useLayoutEffect(() => { shown.set(place === "now"); }, [shown, place]);
  return (
    <div data-tab={path} data-page={place} inert={place !== "now"} className={place === "by" ? "page-by" : place === "off" ? "hidden" : ""}>
      <Activity mode={place === "off" ? "hidden" : "visible"}>
        <ShellContext.Provider value={context}>
          <ShownContext.Provider value={shown}>
            <Page element={element} />
          </ShownContext.Provider>
        </ShellContext.Provider>
      </Activity>
    </div>
  );
}

/**
 * The pages of the bottom tabs. On phones they all stand side by side, finished and drawn, like a row of photos: a swipe
 * only moves them. On a wide screen a page that was left is paused. "next" is a tab that is swiped to before it was ready.
 * @param {{ pages: Record<string, any>, tabs: string[], path: string, next: string | null, context: any, onPlaced: () => void, isBusy: () => boolean }} props
 */
export default function TabDeck({ pages, tabs, path, next, context, onPlaced, isBusy }) {
  const today = localDay();
  const [phone, setPhone] = useState(() => window.innerWidth < 1024);
  const [kept, setKept] = useState({ day: today, list: /** @type {string[]} */ ([]) });
  // A page remembers its day, so waiting pages from yesterday are not used again.
  const before = kept.day === today ? kept.list : kept.list.filter((p) => p === path);
  const needed = [path, next].filter((p) => p !== null && !before.includes(p) && pages[p]);
  if (needed.length > 0 || kept.day !== today) setKept({ day: today, list: [...before, .../** @type {string[]} */ (needed)] });

  useEffect(() => {
    const query = window.matchMedia?.(PHONE);
    if (!query) return;
    const change = () => setPhone(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  // The other tabs are made ready one by one while nobody touches the screen.
  const known = useRef(kept.list);
  useEffect(() => { known.current = kept.list; }, [kept]);
  const names = tabs.join(" ");
  const ready = Boolean(context.business);
  useEffect(() => {
    if (!ready || !phone || savesData()) return;
    let stopped = false;
    let timer = /** @type {any} */ (0);
    const wait = (/** @type {number} */ ms) => new Promise((done) => { timer = setTimeout(done, ms); });
    (async () => {
      await wait(900);
      for (const tab of names.split(" ")) {
        if (stopped) return;
        if (known.current.includes(tab)) continue;
        // Code first: a failed download must not show in a page that nobody opened.
        const ok = await /** @type {any} */ (pageCode)[tab]?.().then(() => true, () => false);
        while (!stopped && isBusy()) await wait(300);
        if (stopped) return;
        if (!ok) continue;
        startTransition(() => setKept((k) => (k.list.includes(tab) ? k : { ...k, list: [...k.list, tab] })));
        await wait(500);
      }
    })();
    return () => { stopped = true; clearTimeout(timer); };
  }, [ready, names, phone, isBusy]);

  const list = kept.list.filter((p) => tabs.includes(p));
  const places = list.map((p) => (p === path ? "now" : p === next || (phone && QUIET.has(p)) ? "by" : "off"));
  useLayoutEffect(onPlaced, [onPlaced, list.join(" "), places.join(" ")]);
  return list.map((p, i) => <Tab key={p} path={p} place={places[i]} context={context} element={pages[p]} />);
}
