import { Check, Lightbulb, Wrench } from "lucide-react";
import { auditSite } from "../../templates/designPolish.js";

// Shows what was fixed automatically and a short checklist for a professional result.
export default function DesignChecks({ site, notes = [], off = [] }) {
  const issues = auditSite(site, off);
  const fixes = issues.filter((i) => i.level === "fix");
  const tips = issues.filter((i) => i.level === "tip");

  return (
    <section className="space-y-2 rounded-2xl border border-sage-200 bg-white p-4 text-sm" aria-label="Design checks">
      <h3 className="font-semibold">Design checks</h3>
      {notes.map((n) => (
        <p key={n} className="flex items-start gap-2 text-slate-700"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-700" /> {n}</p>
      ))}
      {fixes.map((i) => (
        <p key={i.id} className="flex items-start gap-2 text-red-700"><Wrench className="mt-0.5 h-4 w-4 shrink-0" /> {i.message}</p>
      ))}
      {tips.map((i) => (
        <p key={i.id} className="flex items-start gap-2 text-slate-700"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /> {i.message}</p>
      ))}
      {issues.length === 0 && notes.length === 0 && (
        <p className="flex items-center gap-2 text-green-700"><Check className="h-4 w-4" /> Everything we check looks good.</p>
      )}
    </section>
  );
}
