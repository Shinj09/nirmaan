import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { iconAt, nearness } from "../../lib/dock.js";
import TabMarker from "./TabMarker.jsx";

const HOLD_MS = 160; // a tap is shorter
const SLIDE_PX = 10;

/**
 * The phone's bottom bar. A tap opens a page as always. Hold a finger on it, or slide along it, and the icons rise and grow
 * under the finger; letting go opens the one on top, and letting go well above the bar opens nothing.
 * @param {{ tabs: import("./nav.js").NavItem[], badges: Record<string, number>, marker: any, marked: boolean, onOpen: (index: number) => void, onMore: () => void }} props
 */
export default function BottomBar({ tabs, badges, marker, marked, onOpen, onMore }) {
  const bar = useRef(/** @type {HTMLElement | null} */ (null));
  const tip = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const hold = useRef(/** @type {null | { x: number, y: number, id: number, on: boolean, over: number, box: any, icons: HTMLElement[], timer: any }} */ (null));
  const slid = useRef(false); // the click that a browser sends after a slide is not a tap
  const names = [...tabs.map((t) => t.label), "More"];
  useEffect(() => () => clearTimeout(hold.current?.timer), []);

  // Everything here is written straight to the page: a finger moves faster than React should draw.
  function follow(/** @type {number} */ x, /** @type {number} */ y) {
    const h = hold.current;
    if (!h) return;
    const over = iconAt(x, y, h.box, names.length);
    const col = ((x - h.box.left) / h.box.width) * names.length;
    h.icons.forEach((icon, i) => {
      const near = over < 0 ? 0 : nearness(col, i);
      icon.style.transform = `translate3d(${(i + 0.5 - col) * 7 * near}px, ${-38 * near}px, 0) scale(${1 + 0.8 * near})`;
      icon.style.setProperty("--near", near.toFixed(3));
    });
    if (over === h.over) return;
    h.over = over;
    if (over >= 0) navigator.vibrate?.(6);
    if (!tip.current) return;
    tip.current.style.opacity = over < 0 ? "0" : "1";
    if (over < 0) return;
    tip.current.textContent = names[over];
    // Names at the ends stay on the screen.
    const half = tip.current.offsetWidth / 2 + 8;
    const middle = ((over + 0.5) / names.length) * h.box.width;
    tip.current.style.transform = `translate3d(${Math.max(half, Math.min(h.box.width - half, middle))}px, 0, 0) translateX(-50%)`;
  }
  function begin() {
    const h = hold.current;
    if (!h || h.on || !bar.current) return;
    clearTimeout(h.timer);
    h.on = true;
    h.box = bar.current.getBoundingClientRect();
    h.icons = [...bar.current.querySelectorAll(".dock-icon")];
    bar.current.dataset.dock = "on";
    try { bar.current.setPointerCapture(h.id); } catch { /* the finger is already gone */ }
    follow(h.x, h.y);
  }
  function stop() {
    const h = hold.current;
    hold.current = null;
    if (!h) return -1;
    clearTimeout(h.timer);
    if (!h.on) return -1;
    delete bar.current?.dataset.dock;
    for (const icon of h.icons) { icon.style.transform = ""; icon.style.removeProperty("--near"); }
    if (tip.current) tip.current.style.opacity = "0";
    return h.over;
  }
  function onPointerDown(/** @type {any} */ e) {
    slid.current = false;
    stop();
    if (!e.isPrimary || e.button > 0) return;
    hold.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, over: -1, box: null, icons: [], timer: setTimeout(begin, HOLD_MS) };
  }
  function onPointerMove(/** @type {any} */ e) {
    const h = hold.current;
    if (!h || e.pointerId !== h.id) return;
    const [dx, dy] = [e.clientX - h.x, e.clientY - h.y];
    if (h.on) return follow(e.clientX, e.clientY);
    if (Math.hypot(dx, dy) < SLIDE_PX) return;
    h.x = e.clientX;
    h.y = e.clientY;
    begin();
  }
  function onPointerUp(/** @type {any} */ e) {
    if (e.pointerId !== hold.current?.id) return;
    slid.current = hold.current?.on === true;
    const over = stop();
    if (over < 0) return;
    if (over === tabs.length) onMore();
    else onOpen(over);
  }

  return (
    <nav ref={bar} aria-label="Quick"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => { if (slid.current) { slid.current = false; e.preventDefault(); e.stopPropagation(); } }}
      className="dock light-zone glass-dark fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 pb-[env(safe-area-inset-bottom)] text-sage-200 lg:hidden">
      {marked && <TabMarker marker={marker} columns={5} />}
      <span ref={tip} aria-hidden="true" className="dock-tip" />
      {tabs.map((item) => {
        const count = item.badge ? badges[item.badge] || 0 : 0;
        return (
          <NavLink key={item.to} to={item.to} end={item.to === "/dashboard"} draggable={false}
            aria-label={count ? `${item.label}, ${count} new` : undefined}
            className={({ isActive }) =>
              "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium " + (isActive ? "text-amber-400" : "hover:text-white")
            }>
            <DockIcon icon={item.icon} count={count} />
            <span className="dock-name max-w-full truncate px-1">{item.label}</span>
          </NavLink>
        );
      })}
      <button type="button" onClick={onMore} className="w-full flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium hover:text-white">
        <DockIcon icon={MoreHorizontal} />
        <span className="dock-name">More</span>
      </button>
    </nav>
  );
}

function DockIcon({ icon: Icon, count = 0 }) {
  return (
    <span className="dock-icon relative">
      <span className="dock-plate" aria-hidden="true" />
      <Icon className="relative h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </span>
  );
}
