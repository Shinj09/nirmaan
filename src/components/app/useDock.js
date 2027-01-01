import { useEffect } from "react";
import { dockLayout } from "../../lib/dock.js";

const still = () => document.documentElement.dataset.motion === "reduced" || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * Icons near the mouse grow and the others make room, like the Dock on a Mac; the nearest one shows its name.
 * Written straight to the page, because a mouse moves faster than React should draw.
 * @param {{ current: HTMLElement | null }} bar holds the parts: [data-dock-name] grows, [data-dock-gap] only moves aside
 * @param {{ current: HTMLElement | null }} plate the background, which widens with them
 * @param {{ current: HTMLElement | null }} tip the name bubble
 */
export function useDock(bar, plate, tip) {
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    /** @type {HTMLElement[]} */
    let items = [];
    /** @type {{ left: number, width: number, grows: boolean }[]} */
    let parts = [];
    let start = 0;

    // Places at rest. offsetLeft does not see the growing, so this is right in the middle of a movement too.
    const measure = () => {
      start = el.getBoundingClientRect().left;
      items = /** @type {HTMLElement[]} */ ([...el.querySelectorAll("[data-dock-name], [data-dock-gap]")]);
      parts = items.map((item) => ({ left: item.offsetLeft, width: item.offsetWidth, grows: "dockName" in item.dataset }));
    };
    const follow = (/** @type {number} */ x) => {
      const { places, left, right, nearest } = dockLayout(parts, x, still() ? 0 : undefined);
      places.forEach(({ shift, scale }, i) => { items[i].style.transform = `translate3d(${shift.toFixed(2)}px, 0, 0) scale(${scale.toFixed(3)})`; });
      if (plate.current) { plate.current.style.left = -left + "px"; plate.current.style.right = -right + "px"; }
      if (!tip.current || nearest < 0) return;
      const { left: from, width } = parts[nearest];
      tip.current.textContent = items[nearest].dataset.dockName ?? "";
      tip.current.style.opacity = "1";
      tip.current.style.transform = `translate3d(${from + width / 2 + places[nearest].shift}px, ${-width * (places[nearest].scale - 1)}px, 0) translateX(-50%)`;
    };
    const rest = () => {
      delete el.dataset.dock;
      for (const item of items) item.style.transform = "";
      if (plate.current) { plate.current.style.left = ""; plate.current.style.right = ""; }
      if (tip.current) tip.current.style.opacity = "0";
    };
    const move = (/** @type {PointerEvent} */ e) => {
      if (e.pointerType === "touch") return;
      if (!el.dataset.dock) { measure(); el.dataset.dock = "on"; }
      follow(e.clientX - start);
    };
    // With the Tab key the same name and movement show where the focus is.
    const focus = (/** @type {FocusEvent} */ e) => {
      const item = /** @type {HTMLElement} */ (e.target).closest?.("[data-dock-name]");
      if (!item || !item.matches(":focus-visible")) return;
      measure();
      el.dataset.dock = "on";
      const part = parts[items.indexOf(/** @type {HTMLElement} */ (item))];
      if (part) follow(part.left + part.width / 2);
    };

    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", rest);
    el.addEventListener("focusin", focus);
    el.addEventListener("focusout", rest);
    window.addEventListener("resize", rest);
    return () => {
      rest();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", rest);
      el.removeEventListener("focusin", focus);
      el.removeEventListener("focusout", rest);
      window.removeEventListener("resize", rest);
    };
  }, [bar, plate, tip]);
}
