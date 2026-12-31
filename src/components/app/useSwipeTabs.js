import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import { goesOn, hasOpenWork, mayStart, pageShift, slideTime, swipeKind } from "../../lib/swipe.js";

const SPRING = { type: /** @type {const} */ ("spring"), stiffness: 700, damping: 50 };

/**
 * Swiping sideways moves between the phone's bottom tabs, and past the last one to "More".
 * The page follows the finger, and so does the marker above the tabs.
 * @param {{ paths: string[], index: number, moreOpen: boolean, path: string, onGo: (index: number) => void, onMore: () => void }} options index is -1 on a page that is not a tab
 */
export function useSwipeTabs({ paths, index, moreOpen, path, onGo, onMore }) {
  const count = paths.length;
  const areaRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const scrolls = useRef(/** @type {Record<string, number>} */ ({})); // how far down each tab was left
  const x = useMotionValue(0);
  const marker = useMotionValue(Math.max(0, index)); // in tabs: 1.5 is halfway between the second and third
  const [next, setNext] = useState(/** @type {number | null} */ (null)); // the tab that is sliding in
  const { appearance } = useAppearance();
  const still = useReducedMotion() === true || appearance.motion === "reduced";
  const at = moreOpen ? count : index;
  const latest = useRef(/** @type {any} */ (null));
  latest.current = { count, paths, index, at, still, onGo, onMore };

  // Written by hand, so that nothing is left on the pages at rest: any transform there would trap their dialogs.
  const place = useCallback(() => {
    const v = x.get();
    for (const el of /** @type {NodeListOf<HTMLElement>} */ (areaRef.current?.querySelectorAll(":scope > [data-page]") ?? [])) {
      const incoming = el.dataset.page === "in";
      const moves = el.dataset.page !== "off" && (v !== 0 || incoming);
      const from = incoming ? Number(el.dataset.side) * window.innerWidth : 0;
      el.style.transform = moves ? `translate3d(${v + from}px, 0, 0)` : "";
      el.style.willChange = moves ? "transform" : "";
      if (!incoming) el.style.top = "";
    }
  }, [x]);
  useEffect(() => x.on("change", place), [x, place]);

  // The next page waits beside this one, at the height where the person left it.
  useLayoutEffect(() => {
    const el = /** @type {HTMLElement | null} */ (areaRef.current?.querySelector(':scope > [data-page="in"]') ?? null);
    if (el && next !== null) {
      const { index: here, paths } = latest.current;
      el.dataset.side = next > here ? "1" : "-1";
      el.style.top = window.scrollY - (scrolls.current[paths[next]] ?? 0) + "px";
    }
    place();
  }, [next, place]);

  useEffect(() => {
    if (at < 0) return;
    const move = animate(marker, at, latest.current.still ? { duration: 0 } : SPRING);
    return () => move.stop();
  }, [at, marker]);

  // The new page is here: it already stands in its place, so only the bookkeeping changes.
  const first = useRef(true);
  useLayoutEffect(() => {
    x.stop();
    x.set(0);
    setNext(null);
    place();
    if (first.current) first.current = false;
    else if (latest.current.index >= 0) window.scrollTo?.(0, scrolls.current[path] ?? 0);
    if (latest.current.index < 0) return;
    const remember = () => { scrolls.current[path] = window.scrollY; };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [path, x, place]);

  useEffect(() => {
    const area = areaRef.current;
    if (!area || index < 0) return;
    let finger = /** @type {null | { x: number, y: number, dx: number, swiping: boolean, last: [number, number][] }} */ (null);
    let leaving = false;
    let timer = /** @type {any} */ (0);
    const typed = new Set();
    const onInput = (/** @type {Event} */ e) => typed.add(e.target);

    function back() {
      const { at: home, still: now } = latest.current;
      const how = now ? { duration: 0 } : SPRING;
      animate(marker, home, how);
      animate(x, 0, { ...how, onComplete: () => setNext(null) });
    }
    function start(/** @type {TouchEvent} */ e) {
      if (finger?.swiping) back(); // a second finger
      finger = null;
      const t = e.touches[0];
      if (leaving || e.touches.length !== 1 || window.innerWidth >= 1024) return;
      if (!mayStart(/** @type {Element} */ (e.target), t.clientX, window.innerWidth, /** @type {Element} */ (area))) return;
      finger = { x: t.clientX, y: t.clientY, dx: 0, swiping: false, last: [] };
    }
    function move(/** @type {TouchEvent} */ e) {
      if (!finger) return;
      const t = e.touches[0];
      const dx = t.clientX - finger.x;
      if (!finger.swiping) {
        const kind = swipeKind(dx, t.clientY - finger.y);
        if (kind === "unclear") return;
        if (kind === "scroll" || String(window.getSelection() ?? "") || hasOpenWork(/** @type {HTMLElement} */ (area.querySelector(':scope > [data-page="now"]') ?? area), typed)) { finger = null; return; }
        finger.swiping = true;
        finger.x = t.clientX; // from here on, so the page does not jump
        x.stop();
        return;
      }
      const { index: here, count: tabs } = latest.current;
      const to = here + (dx < 0 ? 1 : -1);
      const hasPage = to >= 0 && to < tabs;
      finger.dx = dx;
      finger.last = [...finger.last, /** @type {[number, number]} */ ([e.timeStamp, dx])].slice(-4);
      setNext(hasPage ? to : null);
      x.set(pageShift(dx, window.innerWidth, hasPage));
      marker.stop();
      marker.set(Math.max(0, Math.min(tabs, here - dx / window.innerWidth)));
    }
    function end(/** @type {TouchEvent} */ e) {
      const f = finger;
      finger = null;
      if (!f?.swiping || !f.last.length) return;
      const { index: here, count: tabs, still: now, onGo: go, onMore: more } = latest.current;
      const [first, final] = [f.last[0], f.last[f.last.length - 1]];
      // A finger that rested before letting go is not a flick.
      const speed = e.timeStamp - final[0] > 80 ? 0 : (final[1] - first[1]) / Math.max(1, final[0] - first[0]);
      const width = window.innerWidth;
      const to = here + (f.dx < 0 ? 1 : -1);
      if (e.type === "touchcancel" || to < 0 || !goesOn(f.dx, speed, width)) return back();
      if (to >= tabs) {
        back();
        return more();
      }
      leaving = true;
      const open = () => {
        go(to);
        // Should the page not change after all, this one comes back.
        timer = setTimeout(() => { leaving = false; back(); }, 1500);
      };
      if (now) return open();
      animate(marker, to, SPRING);
      animate(x, f.dx < 0 ? -width : width, { type: "tween", duration: slideTime(width - Math.abs(f.dx), speed), ease: "easeOut", onComplete: open });
    }

    area.addEventListener("input", onInput);
    area.addEventListener("touchstart", start, { passive: true });
    area.addEventListener("touchmove", move, { passive: true });
    area.addEventListener("touchend", end);
    area.addEventListener("touchcancel", end);
    return () => {
      clearTimeout(timer);
      area.removeEventListener("input", onInput);
      area.removeEventListener("touchstart", start);
      area.removeEventListener("touchmove", move);
      area.removeEventListener("touchend", end);
      area.removeEventListener("touchcancel", end);
    };
  }, [index, path, marker, x]);

  return { areaRef, marker, next };
}
