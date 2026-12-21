import { Moon, Sun } from "lucide-react";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import { resolveMode } from "../../lib/appearance.js";

/** One tap between light and dark. "Auto" and colours stay in Appearance. */
export default function ThemeToggle({ className = "" }) {
  const { appearance, update } = useAppearance();
  const dark = resolveMode(appearance.mode) === "dark";
  return (
    <button
      type="button"
      onClick={() => update({ mode: dark ? "light" : "dark" })}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={"grid h-11 w-11 cursor-pointer place-items-center rounded-xl transition-colors hover:bg-forest-800 focus-visible:outline-2 focus-visible:outline-amber-400 " + className}
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
