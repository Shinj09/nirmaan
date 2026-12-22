import { useId, useState } from "react";
import { Check } from "lucide-react";

/**
 * @typedef {{
 *   id: string,
 *   label: string,
 *   title: string,
 *   text: string,
 *   points: string[],
 *   mock: import("react").ReactNode,
 * }} IndustryTab
 */

/**
 * Tabs that show what NIRMAAN does for each kind of business. It follows the WAI-ARIA tabs
 * pattern: arrow keys, Home and End move between tabs, and only the chosen tab is in the Tab order.
 * Every panel stays in the page (hidden when not chosen) so each tab's aria-controls points at
 * something real.
 * @param {{ industries: IndustryTab[] }} props
 */
export default function IndustryTabs({ industries }) {
  const base = useId();
  const [active, setActive] = useState(0);
  const tabId = (/** @type {number} */ i) => base + "-tab-" + i;
  const panelId = (/** @type {number} */ i) => base + "-panel-" + i;

  /** @param {import("react").KeyboardEvent<HTMLDivElement>} e */
  function onKeyDown(e) {
    const last = industries.length - 1;
    /** @type {Record<string, number>} */
    const moves = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    };
    const next = moves[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
    document.getElementById(tabId(next))?.focus();
  }

  return (
    <div className="space-y-8">
      <div
        role="tablist"
        aria-label="Type of business"
        className="mx-auto grid max-w-2xl grid-cols-3 gap-1 rounded-2xl border border-sage-200 bg-white p-1.5 shadow-sm"
        onKeyDown={onKeyDown}
      >
        {industries.map((ind, i) => (
          <button
            key={ind.id}
            id={tabId(i)}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={panelId(i)}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={
              "rounded-xl px-2 py-2.5 text-xs font-semibold leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:px-4 sm:text-sm " +
              (i === active ? "bg-forest-900 text-white shadow" : "text-slate-600 hover:bg-sage-100 hover:text-slate-900")
            }
          >
            {ind.label}
          </button>
        ))}
      </div>

      {industries.map((ind, i) => (
        <div
          key={ind.id}
          id={panelId(i)}
          role="tabpanel"
          aria-labelledby={tabId(i)}
          hidden={i !== active}
          tabIndex={0}
          className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 md:p-10"
        >
          <div className="grid items-center gap-10 md:grid-cols-5">
            <div className="space-y-4 md:col-span-2">
              <h3 className="text-2xl font-bold tracking-tight">{ind.title}</h3>
              <p className="text-slate-600">{ind.text}</p>
              <ul className="space-y-2.5">
                {ind.points.map((p) => (
                  <li key={p} className="flex gap-2.5 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 md:col-span-3">
              {ind.mock}
              <p className="mt-3 text-center text-xs text-slate-500">Sample data shown.</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
