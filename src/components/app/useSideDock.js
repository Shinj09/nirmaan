import { useEffect } from "react";
import { nearness } from "../../lib/dock.js";

const ROW = 46; // px from one icon to the next
const OUT = 24; // px the nearest icon moves out of the bar

/**
 * The narrow sidebar on a computer: icons near the mouse move out and grow, like the Dock on a Mac, and the nearest one
 * shows its name. Written straight to the page, because a mouse moves faster than React should draw.
 * @param {{ current: HTMLElement | null }} bar holds elements with data-dock-name, each with one .side-icon inside
 * @param {{ current: HTMLElement | null }} tip the name bubble
 * @param {boolean} on
 */
export function useSideDock(bar, tip, on) {
  useEffect(() => {
    const el = bar.current;
    if (!on || !el) return;
    /** @type {{ row: HTMLElement, icon: HTMLElement, middle: number }[]} */
    let rows = [];
    let mouse = 0;
    let top = 0;

    // The rows never move themselves, only the icons inside, so their places are read once and not on every move.
    const measure = () => {
      top = el.getBoundingClientRect().top;
      rows = [...el.querySelectorAll("[data-dock-name]")].flatMap((row) => {
        const icon = row.querySelector(".side-icon");
        const box = row.getBoundingClientRect();
        return icon ? [{ row: /** @type {HTMLElement} */ (row), icon: /** @type {HTMLElement} */ (icon), middle: box.top + box.height / 2 }] : [];
      });
    };
    const name = (/** @type {typeof rows[number] | undefined} */ item) => {
      if (!tip.current) return;
      tip.current.style.opacity = item ? "1" : "0";
      if (!item) return;
      tip.current.textContent = item.row.dataset.dockName ?? "";
      tip.current.style.transform = `translate3d(0, ${item.middle - top}px, 0) translateY(-50%)`;
    };
    const follow = (/** @type {number} */ y) => {
      mouse = y;
      let best = rows[0];
      for (const item of rows) {
        const near = nearness((y - item.middle) / ROW + 0.5, 0);
        item.icon.style.transform = near ? `translate3d(${OUT * near}px, 0, 0) scale(${1 + 0.5 * near})` : "";
        item.icon.style.setProperty("--near", near.toFixed(3));
        if (Math.abs(y - item.middle) < Math.abs(y - best.middle)) best = item;
      }
      name(best && Math.abs(y - best.middle) <= ROW / 2 ? best : undefined);
    };
    const rest = () => {
      delete el.dataset.dock;
      for (const { icon } of rows) { icon.style.transform = ""; icon.style.removeProperty("--near"); }
      name(undefined);
    };
    const move = (/** @type {PointerEvent} */ e) => {
      if (e.pointerType === "touch") return;
      if (!el.dataset.dock) { measure(); el.dataset.dock = "on"; }
      follow(e.clientY);
    };
    const again = () => { if (el.dataset.dock) { measure(); follow(mouse); } };
    // With the Tab key the same name and movement show where the focus is.
    const focus = (/** @type {FocusEvent} */ e) => {
      const row = /** @type {HTMLElement} */ (e.target).closest?.("[data-dock-name]");
      if (!row || !row.matches(":focus-visible")) return;
      measure();
      el.dataset.dock = "on";
      follow(rows.find((r) => r.row === row)?.middle ?? 0);
    };

    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", rest);
    el.addEventListener("scroll", again, true);
    el.addEventListener("focusin", focus);
    el.addEventListener("focusout", rest);
    window.addEventListener("resize", rest);
    return () => {
      rest();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", rest);
      el.removeEventListener("scroll", again, true);
      el.removeEventListener("focusin", focus);
      el.removeEventListener("focusout", rest);
      window.removeEventListener("resize", rest);
    };
  }, [bar, tip, on]);
}
