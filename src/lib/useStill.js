import { useReducedMotion } from "motion/react";
import { useAppearance } from "../contexts/AppearanceContext.jsx";

/** True when the person, or their phone, asked for less movement. */
export function useStill() {
  const phone = useReducedMotion() === true;
  return useAppearance().appearance.motion === "reduced" || phone;
}
