import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";

// Fades and lifts its content into view. Use delay to build a sequence.
export function Reveal({ children, delay = 0, y = 16, className = "", as = "div" }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </Tag>
  );
}

// A group whose direct <Item> children appear one after another.
const groupVariants = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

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

// A card that lifts slightly when hovered.
export function HoverCard({ children, className = "" }) {
  return (
    <motion.div
      className={className}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
    >
      {children}
    </motion.div>
  );
}

// Counts up to a number when it first appears.
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString("en-IN"), className = "" }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const { appearance } = useAppearance();
  const reduce = useReducedMotion() || appearance.motion === "reduced";
  const [shown, setShown] = useState(reduce ? value : 0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setShown(value);
      return;
    }
    const controls = animate(0, value, {
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (v) => setShown(v),
    });
    return () => controls.stop();
  }, [inView, value, reduce]);

  return (
    <span ref={ref} className={className}>
      {format(shown)}
    </span>
  );
}