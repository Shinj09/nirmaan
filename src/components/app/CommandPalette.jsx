import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CornerDownLeft, Search } from "lucide-react";
import { rankCommands } from "../../lib/search.js";

/**
 * Ctrl+K (⌘K on Mac): type to jump to any page or run an action. Built as an ARIA combobox, so screen
 * readers hear the highlighted result while arrow keys move through the list.
 * @param {{ open: boolean, onClose: () => void, commands: { id: string, label: string, group: string, icon: any, keywords?: string, run: () => void }[] }} props
 */
export default function CommandPalette({ open, onClose, commands }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const returnFocus = useRef(null);
  const listId = useId();
  const results = useMemo(() => rankCommands(query, commands), [query, commands]);

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement;
    setQuery("");
    setActive(0);
    requestAnimationFrame(() => inputRef.current?.focus());
    return () => returnFocus.current?.focus?.();
  }, [open]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function run(command) {
    onClose();
    command.run();
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(results.length - 1, 0));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      run(results[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  const optionId = (i) => listId + "-" + i;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 px-3 pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: "auto" }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          onMouseDown={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search pages and actions"
            className="surface-solid w-full max-w-lg overflow-hidden rounded-2xl border border-sage-200 bg-white shadow-2xl"
            initial={{ y: -8, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -8, scale: 0.98 }}
            transition={{ type: "tween", duration: 0.15 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-sage-200 px-4">
              <Search className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={results[active] ? optionId(active) : undefined}
                aria-label="Search pages and actions"
                placeholder="Search pages and actions…"
                className="min-h-14 w-full bg-transparent text-base outline-none placeholder:text-slate-400"
              />
              <kbd className="hidden rounded-md border border-sage-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 sm:block">Esc</kbd>
            </div>

            <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="max-h-[min(60vh,24rem)] overflow-y-auto p-2">
              {results.map((c, i) => {
                const Icon = c.icon;
                const selected = i === active;
                return (
                  <li
                    key={c.id}
                    id={optionId(i)}
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => !selected && setActive(i)}
                    onClick={() => run(c)}
                    className={"flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm " + (selected ? "bg-sage-100 text-slate-900" : "text-slate-700")}
                  >
                    <span className={"grid h-8 w-8 shrink-0 place-items-center rounded-lg " + (selected ? "bg-amber-500 text-forest-950" : "bg-sage-100 text-slate-600")}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{c.label}</span>
                    <span className="shrink-0 text-xs text-slate-500">{c.group}</span>
                    {selected && <CornerDownLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
                  </li>
                );
              })}
              {results.length === 0 && (
                <li role="presentation" className="px-3 py-8 text-center text-sm text-slate-500">
                  Nothing matches “{query}”.
                </li>
              )}
            </ul>

            <p className="hidden border-t border-sage-200 px-4 py-2 text-xs text-slate-500 sm:block">
              <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move · <kbd className="font-sans">Enter</kbd> to open
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
