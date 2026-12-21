import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "motion/react";
import { applyAppearance, cleanAppearance, DEFAULT_APPEARANCE, loadAppearance, saveAppearance } from "../lib/appearance.js";

const AppearanceContext = createContext({
  appearance: DEFAULT_APPEARANCE,
  update: (_changes) => {},
  replace: (_all) => {},
  reset: () => {},
});

/** Holds the Customise settings, saves them on this device, and applies them to the page. */
export function AppearanceProvider({ children }) {
  const [appearance, setAppearance] = useState(loadAppearance);

  useEffect(() => {
    applyAppearance(appearance);
    if (appearance.mode !== "auto" || !window.matchMedia) return;
    // Auto: follow the device when it switches between light and dark (for example at sunset).
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyAppearance(appearance);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [appearance]);

  const value = useMemo(() => {
    const store = (next) => {
      const clean = cleanAppearance(next);
      saveAppearance(clean);
      return clean;
    };
    return {
      appearance,
      update: (changes) => setAppearance((current) => store({ ...current, ...changes })),
      // Used when the settings saved in the person's account arrive.
      replace: (all) => setAppearance(store(all)),
      reset: () => setAppearance(store(DEFAULT_APPEARANCE)),
    };
  }, [appearance]);

  return (
    <AppearanceContext.Provider value={value}>
      {/* "always" when the person chose Reduced in Customise, otherwise follow the device. */}
      <MotionConfig reducedMotion={appearance.motion === "reduced" ? "always" : "user"}>{children}</MotionConfig>
    </AppearanceContext.Provider>
  );
}

export const useAppearance = () => useContext(AppearanceContext);
