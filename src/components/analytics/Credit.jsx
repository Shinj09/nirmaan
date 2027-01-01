import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBS } from "../../lib/bsDate.js";
import { booksCall } from "../../lib/books.js";
import { formatRs, parseAmount, sumAmounts } from "../../lib/fees.js";
import { debtors } from "../../lib/tables.js";
import { Card, Field, fieldClass } from "../ui/Card.jsx";
import Modal from "../ui/Modal.jsx";
import { primary, quiet } from "./AddEntry.jsx";

function PaidBack({ business, person, onClose, onDone }) {
  const id = useRef(crypto.randomUUID()); // the same for a retry, so the money is never written down twice
  const [amount, setAmount] = useState(String(person.owed));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(/** @type {string} */ method) {
    const value = parseAmount(amount, { allowZero: false });
    if (value === null || value > person.owed) return setError(`Enter an amount up to ${formatRs(person.owed)}.`);
    setBusy(true);
    setError("");
    const r = await booksCall("collect_credit", { p_business: business.id, p_id: id.current, p_sales: person.sales.map((s) => s.sale_id), p_amount: value, p_method: method }, "Not saved. Please try again.");
    setBusy(false);
    if (r.error) return setError(r.error);
    onDone(`${formatRs(value)} from ${person.name} is written down.`);
  }
  return (
    <Modal title={`${person.name} paid`} onClose={onClose}>
      <Field label="Amount (Rs.)" hint="They can also pay a part. The oldest debt is paid first." error={error}>{(p) => <input {...p} inputMode="decimal" autoComplete="off" className={fieldClass} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => save("cash")} className={primary}>Cash</button>
        <button type="button" disabled={busy} onClick={() => save("bank")} className={primary}>QR, wallet or bank</button>
      </div>
    </Modal>
  );
}

/** Who still has to pay, whatever period is chosen above. Stays hidden when nobody owes anything, unless `always`. */
export default function Credit({ business, always }) {
  const [people, setPeople] = useState(/** @type {ReturnType<typeof debtors> | null} */ (null));
  const [failed, setFailed] = useState("");
  const [paying, setPaying] = useState(/** @type {any} */ (null));
  const [message, setMessage] = useState("");
  const newest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++newest.current;
    const r = await booksCall("credit_list", { p_business: business.id });
    if (turn !== newest.current) return;
    setFailed(r.error);
    if (!r.error) setPeople(debtors(r.data ?? []));
  }, [business.id]);
  useEffect(() => { load(); }, [load]);

  if (failed) return <p className="text-sm text-red-600">Who owes you: {failed}</p>;
  if (!people || (!people.length && !always && !message)) return null;
  return (
    <Card as="section">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">Who owes you</h2>{people.length > 0 && <b className="text-lg">{formatRs(sumAmounts(people.map((p) => p.owed)))}</b>}</div>
      {message && <p role="status" className="mt-2 text-sm font-medium text-forest-800">{message}</p>}
      {people.length === 0 ? <p className="mt-2 text-sm text-slate-600">Nobody. Sales on credit appear here with the name and the amount.</p> : (
        <ul className="mt-2 divide-y divide-sage-200 text-sm">
          {people.map((p) => (
            <li key={p.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
              <div className="min-w-0 flex-1 basis-40"><p className="break-words font-medium">{p.name}</p>
                <p className="text-xs text-slate-500">{p.phone && <><a className="underline" href={"tel:" + p.phone.replace(/[^0-9+]/g, "")}>{p.phone}</a> · </>}since {formatBS(p.sales[0].sold_on)} · {p.sales.length === 1 ? `sale no. ${p.sales[0].sale_no}` : `${p.sales.length} sales`}{p.total > p.owed && ` · ${formatRs(sumAmounts([p.total, -p.owed]))} of ${formatRs(p.total)} paid`}</p></div>
              <b className="tabular-nums">{formatRs(p.owed)}</b>
              <button type="button" onClick={() => { setMessage(""); setPaying(p); }} className={quiet}>Paid back<span className="sr-only"> by {p.name}</span></button>
            </li>
          ))}
        </ul>
      )}
      <AnimatePresence>
        {paying && <PaidBack key={paying.key} business={business} person={paying} onClose={() => setPaying(null)} onDone={(text) => { setPaying(null); setMessage(text); load(); }} />}
      </AnimatePresence>
    </Card>
  );
}
