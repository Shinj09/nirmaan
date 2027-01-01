import { useLayoutEffect, useRef } from "react";
import { animate } from "motion/react";
import { TRAVEL } from "../../lib/motion.js";
import { useStill } from "../../lib/useStill.js";

/**
 * The one way to choose between views. The dark mark travels to the chosen one. On a narrow screen the row scrolls sideways.
 * The mark is measured only when the choice changes, so tabs cost nothing while a page slides or loads.
 * @param {{ label: string, items: [string, any][], value: string, onChange: (id: string) => void, className?: string }} props items are [id, name]
 */
export default function Tabs({ label, items, value, onChange, className = "" }) {
  const row = useRef(/** @type {HTMLDivElement | null} */ (null));
  const last = useRef(/** @type {{ value: string, left: number, width: number } | null} */ (null));
  const still = useStill();

  useLayoutEffect(() => {
    if (last.current?.value === value) return;
    const mark = /** @type {HTMLElement | null} */ (row.current?.querySelector("[data-mark]") ?? null);
    const button = mark?.parentElement;
    if (!mark || !button) return;
    const before = last.current;
    const now = { value, left: button.offsetLeft, width: button.offsetWidth };
    last.current = now;
    if (!before?.width || !now.width || still) return;
    const travel = animate(mark, { x: [before.left - now.left, 0], scaleX: [before.width / now.width, 1] }, TRAVEL);
    return () => travel.stop();
  }, [value, still]);

  // Moves only this row. scrollIntoView would also push the whole page sideways.
  function centre(/** @type {HTMLElement} */ button) {
    const strip = row.current;
    strip?.scrollTo?.({ left: button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2, behavior: still ? "auto" : "smooth" });
  }
  function onKeyDown(/** @type {any} */ e) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const all = [...e.currentTarget.querySelectorAll('[role="tab"]')];
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
  }
  return (
    <div ref={row} role="tablist" aria-label={label} onKeyDown={onKeyDown}
      className={"tab-strip relative flex w-fit max-w-full overflow-x-auto rounded-full bg-white p-1 text-sm shadow-sm ring-1 ring-sage-200 " + className}>
      {items.map(([id, name]) => (
        <button key={id} type="button" role="tab" aria-selected={id === value}
          onClick={(e) => { onChange(id); centre(e.currentTarget); }}
          className={"min-h-10 shrink-0 whitespace-nowrap rounded-full px-4 font-medium transition-colors duration-200 " + (id === value ? "relative text-white" : "relative z-[1] text-slate-600 hover:text-slate-900")}>
          {id === value && <span data-mark="" aria-hidden="true" className="absolute inset-0 origin-left rounded-full bg-forest-900 shadow-sm" />}
          <span className="relative">{name}</span>
        </button>
      ))}
    </div>
  );
}
