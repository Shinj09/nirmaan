import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import { Receipt } from "lucide-react";
import { hasModule } from "../platform/registry.js";
import { Field, fieldClass } from "../components/ui/Card.jsx";
import { nepalToday, periods } from "../lib/books.js";
import Overview from "../components/analytics/Overview.jsx";
import Books from "../components/analytics/Books.jsx";

// /analytics: what sells, and the books behind it, for the owner and admins of every kind of business (migration 0039).

const TABS = [["overview", "Analytics"], ["journal", "Journal"], ["ledger", "Ledger"], ["reports", "Reports"], ["checks", "Checks"]];

export default function Analytics() {
  const { business, role, ready } = useShell();
  const [params, setParams] = useSearchParams();
  const today = nepalToday();
  const list = useMemo(() => periods(today), [today]);
  const [period, setPeriod] = useState("days30");
  const [own, setOwn] = useState({ from: list[2].from, to: today });
  const tab = TABS.some(([id]) => id === params.get("tab")) ? String(params.get("tab")) : "overview";

  if (!ready) return <p className="p-6 text-sm text-slate-600">Loading...</p>;
  if (!business || (role !== "owner" && role !== "admin")) return <p className="p-6 text-sm text-slate-600">Only the owner and admins can see the numbers and the books.</p>;
  const range = period === "own" ? own : list.find((p) => p.id === period) ?? list[2];
  const wrong = !range.from || !range.to || range.from > range.to;

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Analytics and books</h1>
        {hasModule(business, "core.customers") && <Link to="/sales" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-forest-900 px-5 text-sm font-semibold text-white hover:bg-forest-800"><Receipt className="h-4 w-4" aria-hidden="true" /> Record a sale</Link>}
      </header>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Analytics and books">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setParams(id === "overview" ? {} : { tab: id })}
            className={"min-h-11 rounded-full px-4 py-2 text-sm " + (tab === id ? "bg-forest-900 text-white" : "bg-white/70 text-slate-700 ring-1 ring-sage-200 hover:bg-white")}>{name}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Period" className="w-full sm:w-64">{(p) => <select {...p} className={fieldClass} value={period} onChange={(e) => setPeriod(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="own">Choose the days</option></select>}</Field>
        {period === "own" && ["from", "to"].map((k) => <Field key={k} label={k === "from" ? "First day" : "Last day"}>{(p) => <input {...p} type="date" max={today} className={fieldClass} value={own[k]} onChange={(e) => setOwn({ ...own, [k]: e.target.value })} />}</Field>)}
      </div>
      {wrong ? <p role="alert" className="text-sm text-red-600">The first day must be before the last day.</p>
        : tab === "overview" ? <Overview business={business} from={range.from} to={range.to} school={hasModule(business, "school.fees")} />
        : <Books business={business} role={role} view={tab} from={range.from} to={range.to} />}
    </div>
  );
}
