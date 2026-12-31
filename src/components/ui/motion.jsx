import { useEffect, useLayoutEffect, useRef } from "react";
import { animate, motion, useInView } from "motion/react";
import { EASE_OUT, ENTER, MAX_STEPS, STEP, TRAVEL } from "../../lib/motion.js";
import { useStill } from "../../lib/useStill.js";

// Fades and lifts its content into view. Use delay to build a sequence.
export function Reveal({ children, delay = 0, y = 16, className = "", as = "div" }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: EASE_OUT }}
    >
      {children}
    </Tag>
  );
}

// A group whose direct <Item> children appear one after another.
const groupVariants = { hidden: {}, show: { transition: { staggerChildren: STEP } } };
const itemVariants = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: ENTER } };

export function Stagger({ children, className = "", onView = false }) {
  const viewProps = onView
    ? { whileInView: "show", viewport: { once: true, margin: "-60px" } }
    : { animate: "show" };
  return (
    <motion.div className={className} variants={groupVariants} initial="hidden" {...viewProps}>
      {children}
    </motion.div>
  );
}

export function Item({ children, className = "" }) {
  return (
    <motion.div className={className} variants={itemVariants}>
      {children}
    </motion.div>
  );
}

/**
 * One row or card of a list that has just arrived. The first few follow each other; the rest is there at once.
 * It moves once in its life: a page that was kept in the background does not play its list again.
 * @param {{ i?: number, as?: any, className?: string, children?: any, [key: string]: any }} props
 */
export function Enter({ i = 0, as: Tag = "div", children, ...props }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const done = useRef(false);
  const still = useStill();
  useLayoutEffect(() => {
    if (done.current || !ref.current) return;
    done.current = true;
    if (!still && i < MAX_STEPS) animate(ref.current, { opacity: [0, 1], y: [10, 0] }, { ...ENTER, delay: i * STEP });
    // Only its first place counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Tag ref={ref} {...props}>{children}</Tag>;
}

// A card that lifts slightly when hovered, and gives a little under a finger.
export function HoverCard({ children, className = "" }) {
  return (
    <motion.div className={className} whileHover={{ y: -3 }} whileTap={{ scale: 0.985 }} transition={TRAVEL}>
      {children}
    </motion.div>
  );
}

const whole = (/** @type {number} */ n) => Math.round(n).toLocaleString("en-IN");

/** Counts up when it first appears, and from the old number to the new one after that. Writes the text itself, so the page is not drawn again for it. */
export function CountUp({ value, format = whole, className = "" }) {
  const ref = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const inView = useInView(ref, { once: true });
  const still = useStill();
  const shown = useRef(0);
  const write = useRef(format);
  useEffect(() => { write.current = format; });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    if (still || shown.current === value) {
      shown.current = value;
      el.textContent = write.current(value);
      return;
    }
    const counting = animate(shown.current, value, {
      duration: 0.7,
      ease: EASE_OUT,
      onUpdate: (v) => { shown.current = v; el.textContent = write.current(v); },
      onComplete: () => { shown.current = value; el.textContent = write.current(value); },
    });
    return () => counting.stop();
  }, [inView, value, still]);

  return <span ref={ref} className={"tabular-nums " + className}>{format(value)}</span>;
}
