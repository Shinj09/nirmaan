import { ENTER } from "../../lib/motion.js";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import { goesOn, hasOpenWork, mayStart, pageShift, slideTime, swipeKind } from "../../lib/swipe.js";

const SPRING = { type: /** @type {const} */ ("spring"), stiffness: 700, damping: 50 };

/**
 * Swiping sideways moves between the phone's bottom tabs, and past the last one to "More".
 * The page follows the finger, and so do the marker above the tabs and the strip of glass where two pages meet.
 * @param {{ paths: string[], index: number, marker: any, moreOpen: boolean, path: string, onGo: (index: number) => void, onMore: () => void }} options index is -1 on a page that is not a tab
 */
export function useSwipeTabs({ paths, index, marker, moreOpen, path, onGo, onMore }) {
  const count = paths.length;
  const areaRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const scrolls = useRef(/** @type {Record<string, number>} */ ({})); // how far down each tab was left
  const x = useMotionValue(0);
  const [next, setNext] = useState(/** @type {number | null} */ (null)); // the tab that is sliding in
  const { appearance } = useAppearance();
  const still = useReducedMotion() === true || appearance.motion === "reduced";
  const at = moreOpen ? count : index;
  const latest = useRef(/** @type {any} */ (null));
  latest.current = { count, paths, index, at, still, onGo, onMore };

  // Looked up once per change instead of on every frame.
  const parts = useRef(/** @type {{ now: HTMLElement | null, in: HTMLElement | null, seam: HTMLElement | null, side: number }} */ ({ now: null, in: null, seam: null, side: 1 }));
  // Written by hand, so that nothing is left on the pages at rest: any transform there would trap their dialogs.
  const place = useCallback((/** @type {number} */ v) => {
    const { now, in: incoming, seam, side } = parts.current;
    const width = window.innerWidth;
    const from = side * width;
    if (now) now.style.transform = v || incoming ? `translate3d(${v}px, 0, 0)` : "";
    if (incoming) incoming.style.transform = `translate3d(${v + from}px, 0, 0)`;
    if (seam) {
      const edge = side > 0 ? v + width : v;
      seam.style.transform = `translate3d(${edge}px, 0, 0) translateX(-50%)`;
      // It fades at the sides of the screen, so it never pops in or out.
      seam.style.opacity = String(Math.min(1, Math.min(edge, width - edge) / 48));
    }
  }, []);
  useEffect(() => x.on("change", place), [x, place]);
  const find = useCallback(() => {
    const area = areaRef.current;
    const one = (/** @type {string} */ s) => /** @type {HTMLElement | null} */ (area?.querySelector(":scope > " + s) ?? null);
    const before = parts.current;
    parts.current = { ...before, now: one('[data-page="now"]'), in: one('[data-page="in"]'), seam: one("[data-seam]") };
    const { now, in: incoming } = parts.current;
    for (const el of [before.now, before.in]) if (el && el !== incoming) Object.assign(el.style, { transform: "", willChange: "", top: "" });
    for (const el of [now, incoming]) if (el && incoming) el.style.willChange = "transform";
  }, []);

  // The next page waits beside this one, at the height where the person left it.
  useLayoutEffect(() => {
    find();
    const el = parts.current.in;
    if (el && next !== null) {
      const { index: here, paths } = latest.current;
      parts.current.side = next > here ? 1 : -1;
      el.style.top = window.scrollY - (scrolls.current[paths[next]] ?? 0) + "px";
    }
    place(x.get());
  }, [next, place, find, x]);

  useEffect(() => {
    if (at < 0) return;
    const move = animate(marker, at, latest.current.still ? { duration: 0 } : SPRING);
    return () => move.stop();
  }, [at, marker]);

  // The new page is here: it already stands in its place, so only the bookkeeping changes.
  const first = useRef(true);
  const swiped = useRef(false);
  const from = useRef(index);
  const arriving = useRef(/** @type {Animation | undefined} */ (undefined));
  useLayoutEffect(() => {
    x.stop();
    x.set(0);
    setNext(null);
    parts.current.in = null;
    find();
    place(0);
    // After a tap the page comes in from the side of its tab. After a swipe it has already travelled.
    const { index: here, still: calm } = latest.current;
    const way = window.innerWidth < 1024 ? Math.sign(here - from.current) * 28 : 0;
    if (!first.current && !swiped.current && !calm && here >= 0) {
      arriving.current = parts.current.now?.animate?.(
        [{ opacity: 0, transform: from.current < 0 || !way ? "translate3d(0, 8px, 0)" : `translate3d(${way}px, 0, 0)` }, { opacity: 1, transform: "none" }],
        { duration: ENTER.duration * 1000, easing: `cubic-bezier(${ENTER.ease})` });
    }
    swiped.current = false;
    from.current = here;
    if (first.current) first.current = false;
    else if (latest.current.index >= 0) window.scrollTo?.(0, scrolls.current[path] ?? 0);
    if (latest.current.index < 0) return;
    const remember = () => { scrolls.current[path] = window.scrollY; };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [path, x, place, find]);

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
        arriving.current?.cancel();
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
        swiped.current = true;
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

  return { areaRef, next };
}
