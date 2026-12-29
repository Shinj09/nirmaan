import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

/**
 * A small window over the page. Escape and the cross close it, Tab stays inside, and focus goes back to where it was.
 * @param {{ title: string, onClose: () => void, children: import("react").ReactNode }} props
 */
export default function Modal({ title, onClose, children }) {
  const id = useId();
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const before = /** @type {HTMLElement | null} */ (document.activeElement);
    box.current?.focus();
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
      before?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-3 sm:items-center">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-xl outline-none">
        <div className="flex items-start justify-between gap-3">
          <h2 id={id} className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-sage-100"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <div className="mt-3 space-y-4">{children}</div>
      </div>
    </div>
  );
}
