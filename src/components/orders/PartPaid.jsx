import { formatRs, parseAmount, sumAmounts } from "../../lib/fees.js";
import { Field, fieldClass } from "../ui/Card.jsx";

/** What is wrong with a part payment, or "". The database checks it again (migration 0045). */
export function partProblem(/** @type {string} */ paid, /** @type {number} */ total) {
  const value = parseAmount(paid, { allowZero: false });
  if (value === null) return "Write how much they pay now.";
  return value < total ? "" : "That is the whole amount. Use this only when a part stays open.";
}

/** How much is paid now and how. Shows what stays open while the person types. */
export default function PartPaid({ total, paid, onPaid, method, onMethod }) {
  const rest = partProblem(paid, total) ? null : sumAmounts([total, -(parseAmount(paid) ?? 0)]);
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Paid now (Rs.)" hint={rest === null ? "" : `${formatRs(rest)} stays on credit`}>{(p) => <input {...p} inputMode="decimal" autoComplete="off" className={fieldClass} value={paid} onChange={(e) => onPaid(e.target.value)} />}</Field>
      <Field label="How">{(p) => <select {...p} className={fieldClass} value={method} onChange={(e) => onMethod(e.target.value)}><option value="cash">Cash</option><option value="bank">QR, wallet or bank</option></select>}</Field>
    </div>
  );
}
