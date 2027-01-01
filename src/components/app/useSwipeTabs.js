import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate } from "motion/react";
import { ENTER } from "../../lib/motion.js";
import { useStill } from "../../lib/useStill.js";
import { glide, goesOn, hasOpenWork, mayStart, pageShift, swipeKind } from "../../lib/swipe.js";

const SPRING = { type: /** @type {const} */ ("spring"), stiffness: 700, damping: 50 };
const at3d = (/** @type {number} */ x, /** @type {number} */ y = 0) => `translate3d(${x}px, ${y}px, 0)`;

/**
 * Swiping sideways moves between the phone's bottom tabs, and past the last one to "More".
 * The neighbours already stand beside the open page, so a swipe only moves finished pictures: nothing is loaded, laid out
 * or drawn by React while a finger is down. After letting go, the browser slides them by itself, off the main thread.
 * @param {{ paths: string[], index: number, marker: any, moreOpen: boolean, path: string, onGo: (index: number) => void, onMore: () => void }} options index is -1 on a page that is not a tab
 */
export function useSwipeTabs({ paths, index, marker, moreOpen, path, onGo, onMore }) {
  const count = paths.length;
  const areaRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const scrolls = useRef(/** @type {Record<string, number>} */ ({})); // how far down each tab was left
  const [next, setNext] = useState(/** @type {number | null} */ (null)); // a tab that was not ready when a finger asked for it
  const still = useStill();
  const at = moreOpen ? count : index;
  const latest = useRef(/** @type {any} */ (null));
  latest.current = { count, paths, index, at, still, onGo, onMore };

  /** Where everything stands. "on": a finger or a slide is moving it. "leaving": until the page that was swiped to has opened. */
  const view = useRef({ on: false, leaving: false, v: 0, touched: 0, down: false, slides: /** @type {Animation[]} */ ([]), done: /** @type {null | (() => void)} */ (null) });
  const pages = useRef(/** @type {Record<string, HTMLElement>} */ ({}));
  const seam = useRef(/** @type {HTMLElement | null} */ (null));

  // The size of the screen and how far it is scrolled. Asking the browser makes it work out every style again, so it is
  // asked when a swipe starts or ends and not on every move of the finger.
  const screen = useRef({ width: 0, top: 0 });
  const look = useCallback(() => { screen.current = { width: window.innerWidth, top: window.scrollY }; }, []);

  /** What moves, and where each part belongs when the open page stands at v. */
  const layout = useCallback((/** @type {number} */ v) => {
    const { paths, index: here } = latest.current;
    const { width, top } = screen.current;
    const parts = /** @type {[HTMLElement, string][]} */ ([]);
    const now = pages.current[paths[here]];
    if (now) parts.push([now, at3d(v)]);
    for (const side of [-1, 1]) {
      const path = paths[here + side];
      // At the height where the person left it.
      if (pages.current[path]) parts.push([pages.current[path], at3d(v + side * width, top - (scrolls.current[path] ?? 0))]);
    }
    return parts;
  }, []);
  // Written by hand, so that nothing is left on the open page at rest: any transform there would trap its dialogs.
  const place = useCallback((/** @type {number} */ v) => {
    view.current.v = v;
    for (const [el, transform] of layout(v)) el.style.transform = transform;
    if (!seam.current) return;
    const { paths, index: here } = latest.current;
    const beside = v && paths[here + (v < 0 ? 1 : -1)];
    seam.current.style.transform = at3d(v < 0 ? v + screen.current.width : v);
    const seen = beside ? "visible" : "hidden";
    if (seam.current.style.visibility !== seen) seam.current.style.visibility = seen;
  }, [layout]);

  // Small decorations (the AI button's monkey) hold still meanwhile: every frame belongs to the pages.
  const paused = useRef(/** @type {Animation[]} */ ([]));
  const hush = useCallback((/** @type {boolean} */ quiet) => {
    if (!quiet) {
      for (const a of paused.current) a.play();
      paused.current = [];
    } else if (!paused.current.length) {
      paused.current = (document.getAnimations?.() ?? []).filter((a) => "animationName" in a && a.playState === "running");
      for (const a of paused.current) a.pause();
    }
  }, []);

  /** Everything in its place: the open page free, its neighbours just outside the screen, the others out of sight. */
  const rest = useCallback(() => {
    const { paths, index: here } = latest.current;
    const found = /** @type {NodeListOf<HTMLElement>} */ (areaRef.current?.querySelectorAll(":scope > [data-tab]") ?? []);
    pages.current = {};
    for (const el of found) if (el.dataset.page !== "off") pages.current[el.dataset.tab ?? ""] = el;
    seam.current = areaRef.current?.querySelector(":scope > [data-seam]") ?? null;
    for (const [tab, el] of Object.entries(pages.current)) el.style.visibility = Math.abs(paths.indexOf(tab) - here) > 1 ? "hidden" : "";
    if (!view.current.on) look();
    place(view.current.on ? view.current.v : 0); // a page that gets ready during a swipe joins it
    if (view.current.on) return;
    hush(false);
    const now = pages.current[paths[here]];
    if (now) Object.assign(now.style, { transform: "", willChange: "" });
  }, [place, look, hush]);

  const isBusy = useCallback(() => view.current.on || view.current.down || Date.now() - view.current.touched < 500, []);

  useEffect(() => {
    if (at < 0) return;
    const move = animate(marker, at, latest.current.still ? { duration: 0 } : SPRING);
    return () => move.stop();
  }, [at, marker]);

  // The new page is here: after a swipe it already stands in its place, so only the bookkeeping changes.
  const first = useRef(true);
  const swiped = useRef(false);
  const from = useRef(index);
  const arriving = useRef(/** @type {Animation | undefined} */ (undefined));
  useLayoutEffect(() => {
    const moving = view.current;
    for (const a of moving.slides) a.cancel();
    Object.assign(moving, { on: false, leaving: false, v: 0, slides: [], done: null });
    setNext(null);
    const { index: here, still: calm, paths } = latest.current;
    if (first.current) first.current = false;
    else {
      if (here >= 0) window.scrollTo?.(0, scrolls.current[path] ?? 0);
      // After a tap the page comes in from the side of its tab.
      const way = window.innerWidth < 1024 ? Math.sign(here - from.current) * 28 : 0;
      if (!swiped.current && !calm && here >= 0) {
        const page = areaRef.current?.querySelector(':scope > [data-page="now"]');
        arriving.current = page?.animate?.(
          [{ opacity: 0, transform: from.current < 0 || !way ? at3d(0, 8) : at3d(way) }, { opacity: 1, transform: "none" }],
          { duration: ENTER.duration * 1000, easing: `cubic-bezier(${ENTER.ease})` });
      }
    }
    rest();
    swiped.current = false;
    from.current = here;
    if (here < 0) return;
    let timer = /** @type {any} */ (0);
    const remember = () => {
      scrolls.current[paths[here]] = window.scrollY;
      // The neighbours follow once the scrolling has stopped, so they are drawn at the right height before they are needed.
      clearTimeout(timer);
      timer = setTimeout(() => { if (!view.current.on) rest(); }, 140);
    };
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("resize", rest);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", remember);
      window.removeEventListener("resize", rest);
    };
  }, [path, rest]);

  // One set of listeners for all tabs: a second quick swipe may start while the first page is still arriving.
  const onTab = index >= 0;
  useEffect(() => {
    const area = areaRef.current;
    if (!area || !onTab) return;
    const moving = view.current;
    let finger = /** @type {null | { x: number, y: number, dx: number, base: number, swiping: boolean, last: [number, number][] }} */ (null);
    let timer = /** @type {any} */ (0);
    const typed = new Set();
    const onInput = (/** @type {Event} */ e) => typed.add(e.target);
    const openPage = () => /** @type {HTMLElement} */ (area.querySelector(':scope > [data-page="now"]') ?? area);

    /** Slides from here to v without the main thread. The speed of the finger carries over, in px per ms. */
    function slide(/** @type {number} */ v, /** @type {number} */ speed, /** @type {() => void} */ then) {
      const start = layout(moving.v);
      const fromSeam = seam.current?.style.transform;
      const way = v - moving.v;
      const { duration, easing } = glide(way, speed, screen.current.width);
      const side = moving.v || v;
      place(v);
      const done = () => {
        if (moving.done !== done) return;
        for (const a of moving.slides) a.cancel();
        Object.assign(moving, { slides: [], done: null });
        then();
      };
      moving.done = done;
      if (latest.current.still || !way || !area?.animate) return done();
      const how = { duration, easing };
      moving.slides = start.map(([el, transform]) => el.animate([{ transform }, { transform: el.style.transform }], how));
      if (seam.current && fromSeam) {
        const edge = side < 0 ? v + screen.current.width : v;
        seam.current.style.visibility = "visible";
        moving.slides.push(seam.current.animate([{ transform: fromSeam }, { transform: at3d(edge) }], how));
      }
      moving.slides[0].onfinish = done;
    }
    /** Takes hold of pages that are still sliding back. */
    function grab() {
      if (moving.slides.length) {
        const now = pages.current[latest.current.paths[latest.current.index]];
        const v = now ? new DOMMatrixReadOnly(getComputedStyle(now).transform).m41 : 0;
        for (const a of moving.slides) a.cancel();
        Object.assign(moving, { slides: [], done: null });
        place(v);
      }
      return moving.v;
    }
    function back(speed = 0) {
      animate(marker, latest.current.at, latest.current.still ? { duration: 0 } : SPRING);
      slide(0, speed, () => {
        moving.on = false;
        setNext(null);
        rest();
      });
    }
    function start(/** @type {TouchEvent} */ e) {
      moving.down = true;
      if (finger?.swiping && !moving.leaving) back(); // a second finger
      finger = null;
      const t = e.touches[0];
      if (e.touches.length !== 1 || window.innerWidth >= 1024) return;
      if (!mayStart(/** @type {Element} */ (e.target), t.clientX, window.innerWidth, /** @type {Element} */ (area))) return;
      finger = { x: t.clientX, y: t.clientY, dx: 0, base: 0, swiping: false, last: [] };
    }
    function move(/** @type {TouchEvent} */ e) {
      if (!finger) return;
      const t = e.touches[0];
      const { index: here, count: tabs, paths } = latest.current;
      if (!finger.swiping) {
        const kind = swipeKind(t.clientX - finger.x, t.clientY - finger.y);
        if (kind === "unclear") return;
        if (kind === "scroll" || String(window.getSelection() ?? "") || hasOpenWork(openPage(), typed)) { finger = null; return; }
        // The page before this one is still arriving: it jumps to its end, and this finger goes on from there.
        if (moving.leaving) { moving.done?.(); finger.x = t.clientX; return; }
        arriving.current?.cancel();
        finger.swiping = true;
        look();
        finger.base = grab();
        finger.x = t.clientX; // from here on, so the page does not jump
        moving.on = true;
        hush(true);
        for (const [el] of layout(0)) el.style.willChange = "transform";
        return;
      }
      const dx = finger.base + t.clientX - finger.x;
      const to = here + (dx < 0 ? 1 : -1);
      const hasPage = to >= 0 && to < tabs;
      finger.dx = dx;
      finger.last = [...finger.last, /** @type {[number, number]} */ ([e.timeStamp, dx])].slice(-4);
      if (hasPage && !pages.current[paths[to]]) setNext(to);
      place(pageShift(dx, screen.current.width, hasPage));
      marker.stop();
      marker.set(Math.max(0, Math.min(tabs, here - dx / screen.current.width)));
    }
    function end(/** @type {TouchEvent} */ e) {
      moving.down = e.touches.length > 0;
      moving.touched = Date.now();
      const f = finger;
      finger = null;
      if (!f?.swiping) return;
      const { index: here, count: tabs, onGo: go, onMore: more } = latest.current;
      if (!f.last.length) return back();
      const [first, final] = [f.last[0], f.last[f.last.length - 1]];
      // A finger that rested before letting go is not a flick.
      const speed = e.timeStamp - final[0] > 80 ? 0 : (final[1] - first[1]) / Math.max(1, final[0] - first[0]);
      const { width } = screen.current;
      const to = here + (f.dx < 0 ? 1 : -1);
      if (e.type === "touchcancel" || to < 0 || !goesOn(f.dx, speed, width)) return back(speed);
      if (to >= tabs) {
        back();
        return more();
      }
      moving.leaving = true;
      animate(marker, to, latest.current.still ? { duration: 0 } : SPRING);
      slide(f.dx < 0 ? -width : width, speed, () => {
        swiped.current = true;
        go(to);
        // Should the page not change after all, this one comes back.
        clearTimeout(timer);
        timer = setTimeout(() => { if (latest.current.index === here && moving.leaving) { moving.leaving = false; swiped.current = false; back(); } }, 1500);
      });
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
  }, [onTab, marker, layout, place, rest, look, hush]);

  return { areaRef, next, rest, isBusy };
}
