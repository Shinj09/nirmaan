import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, X } from "lucide-react";
import { APP_THEMES } from "../../lib/appearance.js";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import Button from "./Button.jsx";

// Theme and glass for the dashboard. Changes show at once and are saved on this device.
export default function AppearanceDialog({ open, onClose }) {
  const { appearance, update, reset } = useAppearance();

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] grid place-items-center bg-forest-950/30 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="appearance-title"
            className="glass-card w-full max-w-lg space-y-6 p-6"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 id="appearance-title" className="text-lg font-semibold">Appearance</h2>
                <p className="text-sm text-slate-600">Choose how your NIRMAAN dashboard looks. Your website has its own theme in the editor.</p>
              </div>
              <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-sage-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <fieldset>
              <legend className="mb-3 text-sm font-medium">Theme</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {APP_THEMES.map((t) => {
                  const selected = appearance.theme === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      aria-pressed={selected}
                      onClick={() => update({ theme: t.id })}
                      className={
                        "relative overflow-hidden rounded-2xl border bg-white/70 p-3 text-left transition-shadow " +
                        (selected ? "border-forest-700 shadow-lg ring-2 ring-forest-700/30" : "border-sage-200 hover:shadow-md")
                      }
                    >
                      <span className="flex h-10 overflow-hidden rounded-xl">
                        <span className="flex-[2]" style={{ backgroundColor: t.swatch[0] }} />
                        <span className="flex-1" style={{ backgroundColor: t.swatch[1] }} />
                      </span>
                      <span className="mt-2 block text-sm font-semibold">{t.name}</span>
                      <span className="block text-[11px] leading-tight text-slate-500">{t.hint}</span>
                      {selected && (
                        <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-forest-900 shadow">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p id="glass-label" className="text-sm font-medium">Glass effect</p>
                <p className="text-xs text-slate-500">Frosted, see-through panels. Turn off on slow phones.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={appearance.glass}
                aria-labelledby="glass-label"
                onClick={() => update({ glass: !appearance.glass })}
                className={"relative h-6 w-11 shrink-0 rounded-full transition-colors " + (appearance.glass ? "bg-forest-800" : "bg-slate-300")}
              >
                <motion.span
                  className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow"
                  animate={{ x: appearance.glass ? 20 : 0 }}
                  transition={{ type: "spring", stiffness: 600, damping: 35 }}
                />
              </button>
            </div>

            <div className="flex justify-between gap-2 border-t border-sage-200 pt-4">
              <Button variant="ghost" onClick={reset}>Reset</Button>
              <Button onClick={onClose}>Done</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
