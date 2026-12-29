import { useState } from "react";
import { History } from "lucide-react";
import { Card } from "../ui/Card.jsx";
import { activityText, loadActivity } from "../../lib/activity.js";

const PAGE = 20;
const when = (/** @type {string} */ t) => new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

// Important changes and who made them. The database writes the list, so nobody can skip or edit it.
export default function ActivityCard({ business }) {
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load(before = null) {
    setBusy(true);
    const res = await loadActivity(business.id, before);
    setBusy(false);
    setError(Boolean(res.error));
    if (res.error) return;
    setRows((old) => (before ? [...(old ?? []), ...res.rows] : res.rows));
    setMore(res.rows.length === PAGE);
  }

  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold"><History className="h-4 w-4" aria-hidden="true" /> Activity log</h2>
      <p className="mt-1 text-sm text-slate-600">Who changed the team, payment settings, profile or website, and who deleted an order. Kept for one year. Only the owner and admins see it.</p>
      {rows && rows.length === 0 && <p className="mt-4 text-sm text-slate-600">Nothing yet. New changes will show here.</p>}
      {rows && rows.length > 0 && (
        <ul className="mt-4 divide-y divide-sage-200 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:justify-between sm:gap-4">
              <span className="min-w-0 break-words">{activityText(r)}</span>
              <time dateTime={r.created_at} className="shrink-0 text-xs text-slate-500">{when(r.created_at)}</time>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">Could not load the activity log. Please try again.</p>}
      {(!rows || more) && (
        <button type="button" disabled={busy} onClick={() => load(rows ? rows[rows.length - 1].id : null)}
          className="mt-4 rounded-xl border border-sage-300 px-5 py-2.5 text-sm font-semibold hover:bg-sage-100 disabled:opacity-50">
          {busy ? "Loading..." : rows ? "Show older" : "Show activity"}
        </button>
      )}
    </Card>
  );
}
