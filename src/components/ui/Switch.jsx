/** An on/off switch with its words. @param {{ on: boolean, onChange: (on: boolean) => void, label: string, text?: string, disabled?: boolean }} props */
export default function Switch({ on, onChange, label, text = "", disabled = false }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className="flex min-h-11 w-full items-center justify-between gap-4 rounded-xl px-1 py-2 text-left disabled:cursor-not-allowed disabled:opacity-60">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {text && <span className="block text-xs text-slate-600">{text}</span>}
      </span>
      <span aria-hidden="true" className={"relative h-6 w-11 shrink-0 rounded-full transition-colors " + (on ? "bg-emerald-600" : "bg-slate-300")}>
        <span className={"absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform " + (on ? "translate-x-5" : "")} />
      </span>
    </button>
  );
}
