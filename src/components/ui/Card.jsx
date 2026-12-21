import { useId } from "react";

// Shared building blocks, so every page has the same corners, borders, spacing and states.
// Colours come from the theme tokens (sage, slate, forest, amber), so they follow the person's
// colour style and light or dark mode with no extra code.

/** A surface for a group of content. `as` lets it be a section or article for screen readers. */
export function Card({ as: Tag = "div", className = "", children, ...props }) {
  return (
    <Tag className={"rounded-2xl border border-sage-200 bg-white p-6 shadow-sm " + className} {...props}>
      {children}
    </Tag>
  );
}

const TONES = {
  neutral: "bg-sage-100 text-slate-700",
  good: "bg-green-100 text-green-800",
  warn: "bg-amber-100 text-amber-800",
  bad: "bg-red-100 text-red-700",
  info: "bg-blue-100 text-blue-800",
};

/** A small status label. Always has words, so colour is never the only signal. */
export function Badge({ tone = "neutral", className = "", children }) {
  return <span className={"inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold " + (TONES[tone] ?? TONES.neutral) + " " + className}>{children}</span>;
}

/** The look of every text box, select and text area. */
export const fieldClass =
  "w-full min-h-11 rounded-xl border border-sage-300 bg-white px-3.5 py-2.5 text-sm outline-none transition " +
  "placeholder:text-slate-400 focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20 " +
  "aria-[invalid=true]:border-red-500 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * A visible label, the control, an optional hint and an error right under it.
 * The control is passed as a function so it gets the right id and aria attributes:
 *   <Field label="Phone" error={err}>{(p) => <input {...p} className={fieldClass} />}</Field>
 * @param {{ label: string, hint?: string, error?: string, children: (props: object) => import("react").ReactNode, className?: string }} props
 */
export function Field({ label, hint, error, children, className = "" }) {
  const id = useId();
  const describedBy = [hint && id + "-hint", error && id + "-error"].filter(Boolean).join(" ") || undefined;
  return (
    <div className={"space-y-1.5 " + className}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && <p id={id + "-hint"} className="text-xs text-slate-500">{hint}</p>}
      {error && <p id={id + "-error"} className="text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}
