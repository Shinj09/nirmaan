import { motion, useTransform } from "motion/react";

/** The next tab while it slides in under the finger. Its page opens as soon as it has arrived. */
export function IncomingTab({ item, x, side }) {
  const left = useTransform(x, (/** @type {number} */ v) => v + side * window.innerWidth);
  const Icon = item.icon;
  return (
    <motion.div aria-hidden="true" data-testid="incoming-tab" style={{ x: left }}
      className="pointer-events-none fixed inset-x-0 bottom-[var(--shell-bottom)] top-16 z-10 grid place-items-center lg:hidden">
      <div className="grid justify-items-center gap-3 text-slate-600">
        <Icon className="h-10 w-10" />
        <span className="text-lg font-semibold">{item.label}</span>
      </div>
    </motion.div>
  );
}

/** The line above the bottom tabs. It travels with the finger. */
export function TabMarker({ marker, columns }) {
  const x = useTransform(marker, (/** @type {number} */ v) => v * 100 + "%");
  return (
    <motion.span aria-hidden="true" data-testid="tab-marker" style={{ x, width: 100 / columns + "%" }} className="pointer-events-none absolute left-0 top-0 grid justify-items-center">
      <span className="h-[3px] w-10 rounded-b-full bg-amber-400" />
    </motion.span>
  );
}
