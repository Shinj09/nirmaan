import { motion, useTransform } from "motion/react";

/** The line above the bottom tabs. It travels with the finger. */
export default function TabMarker({ marker, columns }) {
  const x = useTransform(marker, (/** @type {number} */ v) => v * 100 + "%");
  return (
    <motion.span aria-hidden="true" data-testid="tab-marker" style={{ x, width: 100 / columns + "%" }} className="pointer-events-none absolute left-0 top-0 grid justify-items-center">
      <span className="h-[3px] w-10 rounded-b-full bg-amber-400" />
    </motion.span>
  );
}
