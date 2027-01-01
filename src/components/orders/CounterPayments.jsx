import { useCallback, useEffect, useRef, useState } from "react";
import { useWhileShown } from "../../contexts/ShellContext.js";
import { formatBS } from "../../lib/bsDate.js";
import { booksCall } from "../../lib/books.js";
import { formatRs } from "../../lib/fees.js";
import { unlessSame } from "../../lib/same.js";
import Button from "../ui/Button.jsx";
import { Badge, Card } from "../ui/Card.jsx";
import { ListSkeleton } from "../ui/Skeleton.jsx";

const PAGE = 20; // the database sends one more, which tells whether there is a next page
const KIND = { full: ["Paid", "good"], part: ["Part paid", "warn"], back: ["Credit paid back", "info"] };

/** Money that came in at the counter and at the tables (migration 0045). */
export default function CounterPayments({ business }) {
  const whileShown = useWhileShown();
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const newest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++newest.current;
    const r = await booksCall("counter_payments", { p_business: business.id, p_offset: page * PAGE }, "Could not load the payments. Please try again.");
    if (turn !== newest.current) return;
    setError(r.error);
    if (!r.error) setRows(unlessSame(r.data ?? []));
  }, [business.id, page]);
  useEffect(() => {
    load();
    return whileShown(load);
  }, [load, whileShown]);

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!rows) return <ListSkeleton />;
  if (!rows.length) return <Card><p className="text-sm text-slate-600">{page ? "Nothing more here." : "No money from the counter or the tables yet."}</p></Card>;
  return (
    <>
      <Card as="section" className="!p-4 sm:!p-6">
        <ul className="divide-y divide-sage-200 text-sm">
          {rows.slice(0, PAGE).map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="break-words font-medium">{r.customer || r.note || "Counter sale"}</p>
                <p className="text-xs text-slate-500">{[`Sale no. ${r.sale_nos.join(", ")}`, r.customer && r.note, formatBS(r.day), r.method === "cash" ? "Cash" : "QR, wallet or bank", r.by_name].filter(Boolean).join(" · ")}</p>
                {r.kind !== "full" && <p className="text-xs text-slate-600">{Number(r.still_owed) > 0 ? `${formatRs(r.still_owed)} still open` : "Nothing open any more"}</p>}
              </div>
              <div className="shrink-0 space-y-1 text-right"><b className="block tabular-nums">{formatRs(r.amount)}</b><Badge tone={KIND[r.kind][1]}>{KIND[r.kind][0]}</Badge></div>
            </li>
          ))}
        </ul>
      </Card>
      {(page > 0 || rows.length > PAGE) && (
        <div className="flex justify-between">
          <Button variant="secondary" disabled={page === 0} onClick={() => { setRows(null); setPage(page - 1); }}>Back</Button>
          <Button variant="secondary" disabled={rows.length <= PAGE} onClick={() => { setRows(null); setPage(page + 1); }}>Next</Button>
        </div>
      )}
    </>
  );
}
