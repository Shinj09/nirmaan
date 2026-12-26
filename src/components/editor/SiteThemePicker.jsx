import { motion } from "motion/react";
import { Check } from "lucide-react";
import { BUTTON_STYLES, SITE_THEMES, themeFromPreset } from "../../templates/siteThemes.js";
import { LAYOUT_OPTIONS } from "../../templates/siteLayout.js";
import { readableOn } from "../../utils/color.js";

const RADIUS = { pill: "9999px", rounded: "0.75rem", square: "0" };
const FONTS = { modern: "system-ui, sans-serif", classic: "Georgia, serif", friendly: '"Trebuchet MS", sans-serif' };

// Ready-made looks for the website, plus button shape and colour. Every change is one
// onChange(patch) call that merges into site.theme, so it works in the editor and in the AI builder.
export default function SiteThemePicker({ theme, onChange, compact = false }) {
  const buttonBg = theme.buttonColor === "primary" ? theme.primaryColor : theme.accentColor;
  return (
    <div className="space-y-5">
      <div className={"grid gap-3 " + (compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4")}>
        {SITE_THEMES.map((t) => {
          const selected = theme.preset === t.id;
          return (
            <motion.button
              key={t.id}
              type="button"
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.97 }}
              aria-pressed={selected}
              aria-label={t.name + " theme, for " + t.for}
              onClick={() => onChange(themeFromPreset(t.id))}
              className={
                "relative overflow-hidden rounded-2xl border bg-white text-left transition-shadow " +
                (selected ? "border-forest-700 shadow-lg ring-2 ring-forest-700/30" : "border-sage-200 hover:shadow-md")
              }
            >
              {/* A tiny website: header bar, headline and a button in this theme. */}
              <span className="block px-3 pb-3 pt-4" style={{ backgroundColor: t.primaryColor, fontFamily: FONTS[t.fontStyle] }}>
                <span className="block h-1.5 w-10 rounded-full bg-white/50" />
                <span className="mt-2 block text-sm font-bold leading-tight text-white">Aa</span>
                <span
                  className="mt-2 inline-block px-2.5 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: t.accentColor, color: readableOn(t.accentColor), borderRadius: RADIUS[t.buttonStyle] }}
                >
                  Shop now
                </span>
              </span>
              <span className="block px-3 py-2">
                <span className="block text-sm font-semibold">{t.name}</span>
                {!compact && <span className="block text-xs leading-tight text-slate-500">{t.for}</span>}
              </span>
              {selected && (
                <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-forest-900 shadow">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">Button shape</legend>
          <div className="inline-flex rounded-xl border border-sage-200 bg-white p-1">
            {BUTTON_STYLES.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={(theme.buttonStyle || "pill") === b.id}
                onClick={() => onChange({ buttonStyle: b.id })}
                className={
                  "px-3 py-1.5 text-xs font-medium transition " +
                  ((theme.buttonStyle || "pill") === b.id ? "bg-forest-900 text-white" : "text-slate-600 hover:bg-sage-100")
                }
                style={{ borderRadius: RADIUS[b.id] === "0" ? "0.25rem" : RADIUS[b.id] }}
              >
                {b.name}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">Button colour</legend>
          <div className="flex items-center gap-2">
            {[
              ["accent", theme.accentColor, "Highlight colour"],
              ["primary", theme.primaryColor, "Main colour"],
            ].map(([id, hex, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={(theme.buttonColor || "accent") === id}
                aria-label={label}
                title={label}
                onClick={() => onChange({ buttonColor: id })}
                className={"h-9 w-9 rounded-full border-2 shadow-sm " + ((theme.buttonColor || "accent") === id ? "border-forest-900 ring-2 ring-forest-900/20" : "border-white")}
                style={{ backgroundColor: hex }}
              />
            ))}
            <label className="ml-1 flex items-center gap-2 text-xs text-slate-600">
              Any colour
              <input
                type="color"
                value={theme.accentColor}
                onChange={(e) => onChange({ accentColor: e.target.value, buttonColor: "accent", preset: "" })}
                className="h-9 w-12 cursor-pointer rounded-lg border bg-white"
                aria-label="Pick any button colour"
              />
            </label>
          </div>
        </fieldset>

        <span
          className="px-5 py-2.5 text-sm font-semibold shadow-lg"
          style={{ backgroundColor: buttonBg, color: readableOn(buttonBg), borderRadius: RADIUS[theme.buttonStyle || "pill"] }}
        >
          Preview button
        </span>
      </div>

      <fieldset className="border-t pt-4">
        <legend className="float-left mb-2 w-full text-sm font-medium text-slate-700">Layout</legend>
        <div className="clear-both grid gap-3 sm:grid-cols-2">
          {LAYOUT_OPTIONS.map((o) => (
            <label key={o.key} className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">{o.label}</span>
              <select
                className="min-h-11 w-full rounded-md border bg-white px-3 py-2 text-sm"
                value={theme[o.key] || o.options[0][0]}
                onChange={(e) => onChange({ [o.key]: e.target.value })}
              >
                {o.options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
