import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Monitor, Moon, Sun, X } from "lucide-react";
import { APP_THEMES, MODES } from "../../lib/appearance.js";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import { useAuth } from "../../contexts/AuthContext.jsx";
import Button from "./Button.jsx";

// The Customise panel: how the NIRMAAN dashboard looks for this person. Every option is a preset
// that was checked for readable contrast in light and dark, so no choice can make text unreadable.
// Business websites have their own colours in the Website editor.

/** A row of choices built on real radio buttons, so arrow keys and screen readers work. */
function Choice({ legend, hint, name, value, options, onChange }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className="mt-2 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-sage-100 p-1">
        {options.map((o) => {
          const Icon = o.icon;
          return (
            <label key={o.id} className="relative">
              <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} className="peer sr-only" />
              <span className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition peer-checked:bg-white peer-checked:font-semibold peer-checked:text-slate-900 peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-forest-700 hover:text-slate-900">
                {Icon && <Icon className="h-4 w-4" aria-hidden="true" />} {o.name}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Toggle({ label, hint, on, onChange }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p id={id} className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
      <button
        type="button" role="switch" aria-checked={on} aria-labelledby={id} onClick={() => onChange(!on)}
        className="grid h-11 w-14 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-forest-700"
      >
        <span className={"relative block h-6 w-11 rounded-full transition-colors " + (on ? "bg-forest-800" : "bg-slate-300")}>
          <motion.span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow" animate={{ x: on ? 20 : 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 35 }} />
        </span>
      </button>
    </div>
  );
}

export default function AppearanceDialog({ open, onClose }) {
  const { appearance, update, reset } = useAppearance();
  const { user } = useAuth();
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex justify-end bg-black/40"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: "auto" }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customise-title"
            className="flex h-full w-full max-w-md flex-col border-l border-sage-200 bg-cream shadow-2xl"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-sage-200 px-6 py-4">
              <div>
                <h2 id="customise-title" className="text-lg font-semibold">Customise</h2>
                <p className="text-sm text-slate-600">
                  How NIRMAAN looks for you. {user ? "Saved to your account, so your other devices match." : "Saved on this device."}
                </p>
              </div>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-sage-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-7 overflow-y-auto px-6 py-5">
              <fieldset>
                <legend className="text-sm font-semibold">Colour style</legend>
                <p className="mt-0.5 text-xs text-slate-500">Your public website keeps its own colours.</p>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {APP_THEMES.map((t) => {
                    const selected = appearance.theme === t.id;
                    return (
                      <label key={t.id} className="relative block cursor-pointer">
                        <input type="radio" name="colour-style" value={t.id} checked={selected} onChange={() => update({ theme: t.id })} className="peer sr-only" />
                        <span className={"block rounded-xl border bg-white p-2.5 transition peer-focus-visible:ring-2 peer-focus-visible:ring-forest-700 " +
                          (selected ? "border-forest-700 ring-1 ring-forest-700" : "border-sage-200 hover:border-sage-300")}>
                          {/* A tiny dashboard: sidebar in the main colour, one highlighted item and button. */}
                          <span className="flex h-12 overflow-hidden rounded-lg border border-black/5" aria-hidden="true">
                            <span className="flex w-1/3 flex-col gap-1 p-1.5" style={{ backgroundColor: t.swatch[0] }}>
                              <span className="h-1.5 rounded-full" style={{ backgroundColor: t.swatch[1] }} />
                              <span className="h-1.5 w-3/4 rounded-full bg-white/30" />
                              <span className="h-1.5 w-2/3 rounded-full bg-white/30" />
                            </span>
                            <span className="flex flex-1 flex-col justify-between bg-slate-50 p-1.5">
                              <span className="h-1.5 w-1/2 rounded-full bg-slate-300" />
                              <span className="h-3 w-8 rounded" style={{ backgroundColor: t.swatch[1] }} />
                            </span>
                          </span>
                          <span className="mt-2 flex items-center justify-between gap-1">
                            <span className="text-sm font-semibold">{t.name}</span>
                            {selected && <Check className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />}
                          </span>
                          <span className="block text-xs leading-snug text-slate-500">{t.hint}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <Choice legend="Light or dark" hint="Auto follows your phone or computer." name="mode" value={appearance.mode}
                onChange={(mode) => update({ mode })}
                options={MODES.map((m) => ({ ...m, icon: m.id === "light" ? Sun : m.id === "dark" ? Moon : Monitor }))} />

              <Choice legend="Text size" hint="Large makes text and buttons bigger everywhere." name="text" value={appearance.text}
                onChange={(text) => update({ text })}
                options={[{ id: "normal", name: "Normal" }, { id: "large", name: "Large" }]} />

              <Choice legend="Spacing" hint="Compact fits more on big screens. Phones and tablets keep large tap areas." name="density"
                value={appearance.density} onChange={(density) => update({ density })}
                options={[{ id: "comfortable", name: "Comfortable" }, { id: "compact", name: "Compact" }]} />

              <Choice legend="Menu on a computer" name="sidebar" value={appearance.sidebar}
                onChange={(sidebar) => update({ sidebar })}
                options={[{ id: "full", name: "Names at the side" }, { id: "icons", name: "Dock at the bottom" }]} />

              <Choice legend="Animations" hint="Reduced turns off slides, moving numbers and the growing icons in the Dock." name="motion" value={appearance.motion}
                onChange={(motion) => update({ motion })}
                options={[{ id: "normal", name: "Normal" }, { id: "reduced", name: "Reduced" }]} />

              <Toggle label="Glass panels" hint="Frosted, see-through cards. Turn off on slower phones."
                on={appearance.glass} onChange={(glass) => update({ glass })} />
            </div>

            <div className="flex justify-between gap-2 border-t border-sage-200 px-6 py-4">
              <Button variant="ghost" onClick={reset}>Reset to default</Button>
              <Button onClick={onClose}>Done</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
