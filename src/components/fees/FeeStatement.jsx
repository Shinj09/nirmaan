import { Ban, Printer } from "lucide-react";
import { formatBoth } from "../../lib/bsDate.js";
import { formatRs, methodName, statementRows } from "../../lib/fees.js";

/**
 * A student's bills and payments, newest first. Used by the Fees page (with the actions) and the family page (read only).
 * @param {{ bills: any[], payments: any[], onCancelBill?: (bill: any) => void, onVoid?: (payment: any) => void, onReceipt?: (payment: any) => void }} props
 */
export default function FeeStatement({ bills, payments, onCancelBill, onVoid, onReceipt }) {
  const rows = statementRows(bills, payments);
  if (rows.length === 0) return <p className="text-sm text-slate-500">No bills or payments yet.</p>;
  const button = "inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-medium ring-1 ring-sage-300 hover:bg-sage-100";
  return (
    <ul className="divide-y divide-sage-200">
      {rows.map((r) =>
        r.kind === "bill" ? (
          <li key={"b" + r.bill.id} className="py-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="min-w-0 flex-1 font-medium">Bill no. {r.bill.bill_no} · {r.bill.period}</p>
              <p className="font-semibold tabular-nums">{formatRs(r.bill.total)}</p>
            </div>
            <p className="text-xs text-slate-500">
              {formatBoth(r.bill.issued_on)}{r.bill.due_on ? " · due " + formatBoth(r.bill.due_on) : ""}
            </p>
            <ul className="mt-1.5 space-y-0.5 text-sm text-slate-600">
              {r.bill.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3"><span>{l.name}</span><span className="tabular-nums">{formatRs(l.amount)}</span></li>
              ))}
            </ul>
            {r.bill.note && <p className="mt-1 text-sm text-slate-600">{r.bill.note}</p>}
            {onCancelBill && (
              <div className="mt-2"><button type="button" className={button} onClick={() => onCancelBill(r.bill)}><Ban className="h-3.5 w-3.5" /> Cancel bill</button></div>
            )}
          </li>
        ) : (
          <li key={"p" + r.payment.id} className="py-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="min-w-0 flex-1 font-medium">
                Payment · receipt no. {r.payment.receipt_no}
                {r.payment.voided && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Voided</span>}
              </p>
              <p className={"font-semibold tabular-nums text-green-700 " + (r.payment.voided ? "line-through opacity-60" : "")}>
                {formatRs(r.payment.amount)}
              </p>
            </div>
            <p className="text-xs text-slate-500">
              {formatBoth(r.payment.paid_on)} · {methodName(r.payment.method)}{r.payment.reference ? " · " + r.payment.reference : ""}
              {r.payment.received_by_name ? " · received by " + r.payment.received_by_name : ""}
            </p>
            {r.payment.note && <p className="mt-1 text-sm text-slate-600">{r.payment.note}</p>}
            {r.payment.voided && r.payment.void_reason && <p className="mt-1 text-sm text-red-700">Why it was voided: {r.payment.void_reason}</p>}
            {(onReceipt || onVoid) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {onReceipt && <button type="button" className={button} onClick={() => onReceipt(r.payment)}><Printer className="h-3.5 w-3.5" /> Receipt</button>}
                {onVoid && !r.payment.voided && <button type="button" className={button} onClick={() => onVoid(r.payment)}><Ban className="h-3.5 w-3.5" /> Void</button>}
              </div>
            )}
          </li>
        ),
      )}
    </ul>
  );
}
