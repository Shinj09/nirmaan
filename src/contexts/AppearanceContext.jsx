import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { applyAppearance, DEFAULT_APPEARANCE, loadAppearance, saveAppearance } from "../lib/appearance.js";

const AppearanceContext = createContext({
  appearance: DEFAULT_APPEARANCE,
  update: () => {},
  reset: () => {},
});

/** Holds the theme and glass setting, saves them, and applies them to the page. */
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

  const value = useMemo(
    () => ({
      appearance,
      update: (changes) =>
        setAppearance((current) => {
          const next = { ...current, ...changes };
          saveAppearance(next);
          return next;
        }),
      reset: () => {
        saveAppearance(DEFAULT_APPEARANCE);
        setAppearance({ ...DEFAULT_APPEARANCE });
      },
    }),
    [appearance]
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export const useAppearance = () => useContext(AppearanceContext);
