import { useState } from "react";
import { formatRs } from "../../lib/fees.js";

// Two simple charts in one colour. Each has its numbers as a table too, for screen readers and for copying.

function AsTable({ rows, first }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-slate-600 hover:underline">Show as a table</summary>
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-left tabular-nums">
          <thead><tr className="text-xs text-slate-500"><th className="py-1.5 pr-3 font-medium">{first}</th><th className="px-3 text-right font-medium">Times</th><th className="pl-3 text-right font-medium">Amount</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key} className="border-t border-sage-200"><td className="py-1.5 pr-3">{r.label}</td><td className="px-3 text-right">{r.count}</td><td className="whitespace-nowrap pl-3 text-right">{formatRs(r.amount)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

/** Income over time. @param {{ rows: { key: string, label: string, amount: number, count: number }[] }} props */
export function TimeChart({ rows }) {
  const [at, setAt] = useState(-1);
  const max = Math.max(1, ...rows.map((r) => r.amount));
  const shown = rows[at] ?? null;
  return (
    <div>
      <p className="min-h-5 text-sm text-slate-600" aria-hidden="true">{shown ? <><b className="text-slate-900">{formatRs(shown.amount)}</b> · {shown.label} · {shown.count} {shown.count === 1 ? "payment" : "payments"}</> : `Highest: ${formatRs(max)}`}</p>
      <div className="mt-2 flex h-44 items-end gap-[2px] border-b border-sage-300" aria-hidden="true" onMouseLeave={() => setAt(-1)}>
        {rows.map((r, i) => (
          <div key={r.key} className="flex h-full min-w-0 flex-1 items-end justify-center" onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}>
            <div className={"w-full max-w-8 rounded-t-[4px] bg-amber-600 " + (at === -1 || at === i ? "" : "opacity-50")} style={{ height: r.amount ? Math.max(2, (r.amount / max) * 100) + "%" : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-xs text-slate-500" aria-hidden="true"><span>{rows[0]?.label}</span>{rows.length > 1 && <span>{rows[rows.length - 1].label}</span>}</div>
      <AsTable rows={rows} first="When" />
    </div>
  );
}

/** A ranked list with bars. @param {{ rows: { key: string, label: string, amount: number, note?: string }[], value?: (r: any) => string }} props */
export function RankBars({ rows, value = (r) => formatRs(r.amount) }) {
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}{r.note && <span className="text-slate-500"> · {r.note}</span>}</span>
            <span className="shrink-0 font-semibold tabular-nums">{value(r)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-sage-100" aria-hidden="true"><div className="h-2 rounded-full bg-amber-600" style={{ width: Math.max(1, (r.amount / max) * 100) + "%" }} /></div>
        </li>
      ))}
    </ul>
  );
}
