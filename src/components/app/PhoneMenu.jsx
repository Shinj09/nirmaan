import { EASE_OUT } from "../../lib/motion.js";
import { Activity, useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { X } from "lucide-react";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";

const AWAY = 320; // px: a little more than the panel is wide, so its shadow is gone too

/**
 * The menu on phones and tablets. It slides in from the right, above "More", and a finger can push it back.
 * It is built once while the app is quiet and then only moves, so it opens at once.
 */
export default function PhoneMenu({ open, onClose, children }) {
  const x = useMotionValue(AWAY);
  const shade = useTransform(x, [0, AWAY], [1, 0]);
  const [built, setBuilt] = useState(open);
  const [seen, setSeen] = useState(open); // stays true until it has slid away
  const { appearance } = useAppearance();
  const still = useReducedMotion() === true || appearance.motion === "reduced";
  const first = useRef(true);
  if (open && !seen) { setSeen(true); setBuilt(true); }

  useEffect(() => {
    if (built || window.innerWidth >= 1024) return;
    const timer = setTimeout(() => setBuilt(true), 2500);
    return () => clearTimeout(timer);
  }, [built]);

  useEffect(() => {
    if (first.current && !open) { first.current = false; return; }
    first.current = false;
    const move = animate(x, open ? 0 : AWAY, {
      type: "tween", duration: still ? 0 : 0.2, ease: EASE_OUT, onComplete: () => { if (!open) setSeen(false); },
    });
    return () => move.stop();
  }, [open, still, x]);

  if (!built) return null;
  return (
    <div data-testid="phone-menu" data-open={open} inert={!open} className={"lg:hidden " + (seen ? "" : "invisible")}>
      <motion.div className="fixed inset-0 z-40 bg-black/50" style={{ opacity: shade, pointerEvents: open ? "auto" : "none" }} onClick={onClose} />
      <motion.aside
        className="phone-menu fixed inset-y-0 right-0 z-50 w-72 max-w-[85vw] will-change-transform"
        style={{ x }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0, right: 1 }}
        dragDirectionLock
        onDragEnd={(_, info) => { if (info.offset.x > 80 || info.velocity.x > 400) onClose(); }}
      >
        <Activity mode={seen ? "visible" : "hidden"}>
          <button type="button" onClick={onClose} aria-label="Close menu"
            className="absolute right-2 top-5 z-10 grid h-11 w-11 place-items-center rounded-lg text-white hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
          {children}
        </Activity>
      </motion.aside>
    </div>
  );
}
