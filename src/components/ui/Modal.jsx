import { useEffect, useId, useRef, useState } from "react";
import { motion, useIsPresent } from "motion/react";
import { X } from "lucide-react";
import { ENTER, EXIT } from "../../lib/motion.js";

/**
 * A small window over the page. Escape and the cross close it, Tab stays inside, and focus goes back to where it was.
 * On a phone it comes up from below, on a computer it grows a little. Inside <AnimatePresence> it also leaves that way.
 * @param {{ title: string, onClose: () => void, children: import("react").ReactNode }} props
 */
export default function Modal({ title, onClose, children }) {
  const id = useId();
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const close = useRef(onClose);
  const here = useIsPresent();
  const [away] = useState(() => (window.innerWidth < 640 ? { opacity: 0, y: 56 } : { opacity: 0, y: 10, scale: 0.97 }));
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!here) return;
    const before = /** @type {HTMLElement | null} */ (document.activeElement);
    box.current?.focus({ preventScroll: true });
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab" || !box.current) return;
      const items = /** @type {NodeListOf<HTMLElement>} */ (box.current.querySelectorAll("button:not(:disabled), input:not(:disabled), select, textarea, a[href]"));
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [here]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: ENTER }} exit={{ opacity: 0, transition: EXIT }} inert={!here}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-3 sm:items-center">
      <motion.div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        initial={away} animate={{ opacity: 1, y: 0, scale: 1, transition: ENTER }} exit={{ ...away, transition: EXIT }}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-2xl outline-none sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id={id} className="text-lg font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-sage-100"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <div className="mt-3 space-y-4">{children}</div>
      </motion.div>
    </motion.div>
  );
}
