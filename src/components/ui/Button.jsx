import { motion } from "motion/react";
import { LoaderCircle } from "lucide-react";

// One button for the whole dashboard. Colours come from the theme, so buttons follow the
// owner's chosen theme. color="custom" with hex="#rrggbb" gives any colour (text turns dark
// or white automatically so it stays readable).
const VARIANTS = {
  primary: "bg-forest-900 text-white shadow-lg shadow-forest-900/20 ring-1 ring-inset ring-white/10 hover:bg-forest-800",
  accent: "bg-amber-500 text-forest-950 shadow-lg shadow-amber-600/25 ring-1 ring-inset ring-white/25 hover:bg-amber-400",
  secondary: "border border-sage-300 bg-white/80 text-slate-800 hover:border-forest-700/40 hover:bg-white",
  glass: "glass text-slate-800 shadow-sm hover:bg-white/90",
  ghost: "text-slate-600 hover:bg-sage-100 hover:text-slate-900",
  danger: "bg-red-600 text-white hover:bg-red-700",
};
const SIZES = {
  sm: "min-h-9 gap-1.5 rounded-lg px-3 text-xs",
  md: "min-h-11 gap-2 rounded-xl px-4 text-sm",
  lg: "min-h-12 gap-2 rounded-2xl px-6 text-base",
};

// Picks black or white text for a background colour (WCAG relative luminance).
export function textOn(hex) {
  const ch = (i) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * ch(0) + 0.7152 * ch(1) + 0.0722 * ch(2);
  return l > 0.36 ? "#0b1512" : "#ffffff";
}

/**
 * @param {{ variant?: string, size?: "sm" | "md" | "lg", hex?: string, loading?: boolean, disabled?: boolean,
 *   className?: string, style?: import("react").CSSProperties, children?: import("react").ReactNode,
 *   type?: "button" | "submit" | "reset", [key: string]: any }} props
 */
export default function Button({
  variant = "primary",
  size = "md",
  hex,
  loading = false,
  disabled,
  className = "",
  style,
  children,
  type = "button",
  ...props
}) {
  const custom = typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex);
  return (
    <motion.button
      type={type}
      whileHover={disabled || loading ? undefined : { y: -1 }}
      whileTap={disabled || loading ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      style={custom ? { backgroundColor: hex, color: textOn(hex), ...style } : style}
      className={
        "inline-flex items-center justify-center font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 " +
        SIZES[size] +
        " " +
        (custom ? "shadow-lg ring-1 ring-inset ring-white/15" : VARIANTS[variant]) +
        " " +
        className
      }
      {...props}
    >
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </motion.button>
  );
}
