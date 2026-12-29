import { useEffect, useState } from "react";
import { AlertTriangle, Check, Pencil } from "lucide-react";
import { formatRs } from "../../lib/fees.js";
import { formatBS } from "../../lib/bsDate.js";
import { addDays, nepalToday } from "../../lib/books.js";
import { hasModule } from "../../platform/registry.js";
import { EXPENSES, KIND_NAMES, dayBookRows, entriesOn, markTwins, payment, rowProblem, saveRow, totalsNote } from "../../lib/dayBook.js";

const field = "min-h-11 w-full rounded-lg border border-sage-300 bg-white px-2.5 text-sm outline-none focus:border-forest-700";
const PAID = { cash: "Cash", bank: "Bank or wallet", later: "Not paid yet" };

/** The lines read from a photo. The owner checks them; only the ticked ones are saved. */
export default function DayBookCard({ business, page, onOpenBooks }) {
  const today = nepalToday();
  const [rows, setRows] = useState(/** @type {any[]} */ ([]));
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let here = true;
    const read = dayBookRows(page, today);
    entriesOn(business.id, read.map((/** @type {any} */ r) => r.day)).then((r) => {
      if (!here) return;
      setRows(markTwins(read, r.entries));
      setNote(r.error);
      setReady(true);
    });
    return () => { here = false; };
    // The photo is read once; "today" must not start it again at midnight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business.id, page]);

  const change = (/** @type {string} */ id, /** @type {object} */ part) => setRows((all) => all.map((r) => (r.id === id ? { ...r, error: "", ...part } : r)));
  const chosen = rows.filter((r) => r.on && r.status !== "saved");
  const saved = rows.filter((r) => r.status === "saved").length;
  const different = totalsNote(rows, page, formatRs);

  async function save() {
    let wrong = false;
    for (const r of chosen) {
      const error = rowProblem(r, today);
      if (error) { change(r.id, { error }); if (!wrong) setOpen(r.id); wrong = true; }
    }
    if (wrong) return;
    setBusy(true);
    setOpen("");
    // One after the other, in the order of the page, so the numbers in the journal follow the day book.
    for (const r of chosen) {
      const res = await saveRow(business.id, r, { oldestSale: addDays(today, -30), sales: hasModule(business, "core.customers") });
      change(r.id, res.error ? { error: res.error } : { status: "saved" });
    }
    setBusy(false);
  }

  if (!ready) return <p className="mt-2 text-xs text-slate-600">Comparing with your books...</p>;
  return (
    <div className="mt-2 rounded-2xl border border-sage-200 bg-white p-3 text-sm shadow-sm">
      <ul className="divide-y divide-sage-200">
        {rows.map((r) => {
          const pay = payment(r.kind);
          const kind = KIND_NAMES.find((k) => k.id === r.kind)?.name;
          const done = r.status === "saved";
          return (
            <li key={r.id} className="py-2">
              <div className="flex items-start gap-1">
                <label className="grid h-11 w-9 shrink-0 cursor-pointer place-items-center">
                  {done ? <Check className="h-4 w-4 text-green-700" aria-label="Saved" /> : <input type="checkbox" className="h-5 w-5 accent-forest-900" disabled={busy} checked={r.on} onChange={(e) => change(r.id, { on: e.target.checked })} aria-label={`Save ${r.memo || "this line"}`} />}
                </label>
                <div className="min-w-0 flex-1 py-1">
                  <p className="flex justify-between gap-2"><span className="min-w-0 break-words font-medium">{r.memo || "No text"}</span><b className="shrink-0 tabular-nums">{Number(String(r.amount).replace(/[,\s]/g, "")) ? formatRs(Number(String(r.amount).replace(/[,\s]/g, ""))) : "Rs. ?"}</b></p>
                  <p className="text-xs text-slate-600">{[formatBS(r.day), r.kind === "expense" ? EXPENSES.find(([k]) => k === r.category)?.[1] : kind, pay.asks && PAID[r.money]].filter(Boolean).join(" · ")}</p>
                  {!done && r.why.map((/** @type {string} */ w) => <p key={w} className="mt-0.5 flex gap-1 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />{w}</p>)}
                  {r.error && <p role="alert" className="mt-0.5 text-xs text-red-600">{r.error}</p>}
                </div>
                {!done && <button type="button" disabled={busy} aria-expanded={open === r.id} aria-label={`Change ${r.memo || "this line"}`} onClick={() => setOpen(open === r.id ? "" : r.id)} className="grid h-11 w-9 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-sage-100"><Pencil className="h-4 w-4" /></button>}
              </div>
              {open === r.id && !done && (
                <div className="mt-1 grid grid-cols-2 gap-2 pl-9">
                  <input aria-label="What it was for" className={field + " col-span-2"} maxLength={200} value={r.memo} onChange={(e) => change(r.id, { memo: e.target.value })} />
                  <input aria-label="Amount in rupees" inputMode="decimal" className={field} value={r.amount} onChange={(e) => change(r.id, { amount: e.target.value })} />
                  <input aria-label="Day" type="date" max={today} className={field} value={r.day} onChange={(e) => change(r.id, { day: e.target.value })} />
                  <select aria-label="What happened" className={field + " col-span-2"} value={r.kind} onChange={(e) => change(r.id, { kind: e.target.value, money: r.money === "later" && !payment(e.target.value).later ? "cash" : r.money })}>{KIND_NAMES.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
                  {r.kind === "expense" && <select aria-label="Kind of expense" className={field} value={r.category} onChange={(e) => change(r.id, { category: e.target.value })}>{EXPENSES.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>}
                  {pay.asks && <select aria-label="How it was paid" className={field} value={r.money} onChange={(e) => change(r.id, { money: e.target.value })}>{Object.entries(PAID).filter(([k]) => k !== "later" || pay.later).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {page.more && <p className="mt-2 text-xs text-amber-800">The page has more lines than I could read. Send a photo of the rest too.</p>}
      {different && <p className="mt-2 text-xs text-amber-800">{different} A number may be misread, or a line may be missing.</p>}
      {note && <p className="mt-2 text-xs text-amber-800">{note}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {chosen.length > 0 && <button type="button" disabled={busy} onClick={save} className="min-h-11 rounded-full bg-forest-900 px-4 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : `Save ${chosen.length} ${chosen.length === 1 ? "line" : "lines"}`}</button>}
        {saved > 0 && !busy && <button type="button" onClick={onOpenBooks} className="min-h-11 rounded-full px-4 text-xs font-semibold ring-1 ring-sage-300 hover:bg-sage-100">{saved} saved. Open the journal</button>}
      </div>
      {saved === 0 && <p className="mt-2 text-xs text-slate-600">Compare each line with your book first. Saved lines can be taken back, but never erased.</p>}
    </div>
  );
}
