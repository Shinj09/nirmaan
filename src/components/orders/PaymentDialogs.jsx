import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase.js";
import { REJECT_REASONS, amountDue, cleanAmount, money } from "../../lib/payments.js";
import { Field, fieldClass } from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import Modal from "../ui/Modal.jsx";

// What the team decides about the money of an order. The database checks the person and the amount again,
// and answers a second tap without counting twice (migration 0040).

const NOT_YET = ["awaiting_payment", "payment_check", "new"];

/** One call with a busy state and an error text. */
function useCall(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(name, args) {
    setBusy(true);
    setError("");
    const { error: failed } = await supabase.rpc(name, args);
    setBusy(false);
    if (failed) return setError(failed.message);
    onDone();
  }
  return { busy, error, setError, run };
}

const Problem = ({ text }) => (text ? <p role="alert" className="text-sm text-red-600">{text}</p> : null);

function ConfirmSale({ order, on, onChange }) {
  if (!NOT_YET.includes(order.status)) return null;
  return (
    <label className="flex min-h-11 items-start gap-3 text-sm">
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>Also confirm the order<span className="block text-xs text-slate-600">Off: the payment is written down, and you confirm the order later.</span></span>
    </label>
  );
}

function Method({ value, onChange, label }) {
  return (
    <Field label={label}>
      {(p) => (
        <select {...p} className={fieldClass} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="bank">Bank, eSewa, Khalti or QR</option>
          <option value="cash">Cash</option>
        </select>
      )}
    </Field>
  );
}

/** "The money arrived": what the customer sent becomes a payment. */
export function VerifyDialog({ order, claim, onClose, onDone }) {
  const due = amountDue(order);
  const [amount, setAmount] = useState(String(Math.min(due, Number(claim.claimed_amount))));
  const [confirm, setConfirm] = useState(true);
  const { busy, error, setError, run } = useCall(onDone);
  const value = cleanAmount(amount);

  function save(e) {
    e.preventDefault();
    if (!value) return setError("Enter the amount that arrived.");
    run("verify_payment", { p_submission: claim.id, p_amount: value, p_confirm: confirm });
  }
  return (
    <Modal title={"Confirm payment for order #" + order.order_no} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-800">First look in your own payment app or bank account. A screenshot can be fake.</p>
        <p className="text-sm">Customer says: <b>{money(claim.claimed_amount)}</b>. Still to pay: <b>{money(due)}</b>.</p>
        <Field label="Amount that arrived (Rs.)">{(p) => <input {...p} className={fieldClass} inputMode="decimal" maxLength={12} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        {value > 0 && value < due && <p className="text-sm text-slate-700">{money(due - value)} will still be open. The customer sees that on the order page.</p>}
        <ConfirmSale order={order} on={confirm} onChange={setConfirm} />
        <Problem text={error} />
        <Button type="submit" loading={busy} className="w-full">{confirm && NOT_YET.includes(order.status) ? "Confirm payment and order" : "Confirm payment"}</Button>
        <p className="text-xs text-slate-600">This cannot be undone. Money you give back later is written down as a refund.</p>
      </form>
    </Modal>
  );
}

export function RejectDialog({ order, claim, onClose, onDone }) {
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [other, setOther] = useState("");
  const { busy, error, setError, run } = useCall(onDone);

  function save(e) {
    e.preventDefault();
    const text = reason === "other" ? other.trim() : reason;
    if (text.length < 3) return setError("Write a reason. The customer sees it.");
    run("reject_payment", { p_submission: claim.id, p_reason: text });
  }
  return (
    <Modal title={"Reject payment for order #" + order.order_no} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Reason" hint={"The customer sees this on the order page" + (order.status === "cancelled" ? "." : " and can send the right details again.")}>
          {(p) => (
            <select {...p} className={fieldClass} value={reason} onChange={(e) => setReason(e.target.value)}>
              {REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}
              <option value="other">Another reason</option>
            </select>
          )}
        </Field>
        {reason === "other" && <Field label="Your reason">{(p) => <input {...p} className={fieldClass} maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} />}</Field>}
        <Problem text={error} />
        <Button type="submit" variant="danger" loading={busy} className="w-full">Reject payment</Button>
        <p className="text-xs text-slate-600">What the customer sent is kept.</p>
      </form>
    </Modal>
  );
}

/** Money without anything sent by the customer: agreed on WhatsApp, cash, or the rest of a part payment. */
export function ReceiveDialog({ order, onClose, onDone }) {
  const due = amountDue(order);
  const [id] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(String(due));
  const [method, setMethod] = useState(order.payment_method === "qr" ? "bank" : "cash");
  const [confirm, setConfirm] = useState(true);
  const { busy, error, setError, run } = useCall(onDone);

  function save(e) {
    e.preventDefault();
    const value = cleanAmount(amount);
    if (!value) return setError("Enter the amount you received.");
    run("receive_payment", { p_order: order.id, p_id: id, p_amount: value, p_method: method, p_confirm: confirm });
  }
  return (
    <Modal title={"Payment received for order #" + order.order_no} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm">Still to pay: <b>{money(due)}</b>. Write down only money you really have.</p>
        <Field label="Amount received (Rs.)">{(p) => <input {...p} className={fieldClass} inputMode="decimal" maxLength={12} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Method label="How it was paid" value={method} onChange={setMethod} />
        <ConfirmSale order={order} on={confirm} onChange={setConfirm} />
        <Problem text={error} />
        <Button type="submit" loading={busy} className="w-full">Save payment</Button>
      </form>
    </Modal>
  );
}

/** What the customer has paid and not got back. An order marked paid before 0040 has no amount written down: its total counts. */
export const refundable = (order) => Math.round(((order.paid_at && !Number(order.paid_amount) ? Number(order.total) : Number(order.paid_amount || 0)) - Number(order.refunded_amount || 0)) * 100) / 100;

export function RefundDialog({ order, onClose, onDone }) {
  const most = refundable(order);
  const [id] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(String(most));
  const [method, setMethod] = useState("bank");
  const [reason, setReason] = useState("");
  const { busy, error, setError, run } = useCall(onDone);

  function save(e) {
    e.preventDefault();
    const value = cleanAmount(amount);
    if (!value) return setError("Enter the amount you gave back.");
    if (reason.trim().length < 3) return setError("Write why.");
    run("refund_payment", { p_order: order.id, p_id: id, p_amount: value, p_method: method, p_reason: reason.trim() });
  }
  return (
    <Modal title={"Refund for order #" + order.order_no} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-800">NIRMAAN does not send money. Give it back yourself first, then write it down here.</p>
        <Field label="Amount given back (Rs.)" hint={"At most " + money(most) + "."}>{(p) => <input {...p} className={fieldClass} inputMode="decimal" maxLength={12} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Method label="How you gave it back" value={method} onChange={setMethod} />
        <Field label="Why" hint="Only your team sees this.">{(p) => <input {...p} className={fieldClass} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        <Problem text={error} />
        <Button type="submit" variant="danger" loading={busy} className="w-full">Write down refund</Button>
      </form>
    </Modal>
  );
}

const EVENT = {
  submitted: (e) => `Customer sent a payment of ${money(e.amount)}`,
  checking: () => "Started checking",
  accepted: (e) => `Payment of ${money(e.amount)} confirmed`,
  rejected: () => "Payment rejected",
  received: (e) => `${money(e.amount)} received`,
  refunded: (e) => `${money(e.amount)} given back`,
  confirmed: () => "Order confirmed",
};

/** Who did what and when. Nobody can change it. */
export function PaymentHistory({ orderId }) {
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [picture, setPicture] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let open = true;
    supabase.from("payment_events").select("id, kind, amount, note, actor_name, created_at, claim:payment_submissions(ref, proof_path)").eq("order_id", orderId).order("id").limit(100).then(({ data, error }) => { if (open) { setFailed(Boolean(error)); setRows(data ?? []); } });
    return () => { open = false; };
  }, [orderId]);
  if (!rows) return <p className="text-sm text-slate-600">Loading...</p>;
  if (failed) return <p role="alert" className="text-sm text-red-600">Could not load the history. Close it and try again.</p>;
  if (!rows.length) return <p className="text-sm text-slate-600">No payment history for this order.</p>;
  return (
    <ol className="space-y-2 border-l-2 border-sage-200 pl-4 text-sm">
      {rows.map((e) => (
        <li key={e.id}>
          <p>{EVENT[e.kind]?.(e) ?? e.kind}{e.note && <span className="text-slate-600">: {e.note}</span>}</p>
          {e.kind === "submitted" && e.claim?.ref && <p className="break-all text-xs text-slate-600">Transaction number: {e.claim.ref}</p>}
          <p className="text-xs text-slate-600">{[e.actor_name, new Date(e.created_at).toLocaleString()].filter(Boolean).join(" · ")}</p>
          {e.kind === "submitted" && e.claim?.proof_path && (picture === e.id ? <Proof path={e.claim.proof_path} /> : <button type="button" onClick={() => setPicture(e.id)} className="min-h-11 underline">Show screenshot</button>)}
        </li>
      ))}
    </ol>
  );
}

/** The customer's screenshot: a private file, opened with a link that works for five minutes. Loaded only when the row is open. */
export function Proof({ path }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let open = true;
    supabase.storage.from("payment-proofs").createSignedUrl(path, 300).then(({ data }) => {
      if (!open) return;
      if (data?.signedUrl) setUrl(data.signedUrl);
      else setFailed(true);
    }, () => open && setFailed(true));
    return () => { open = false; };
  }, [path]);
  if (failed) return <p className="text-slate-600">The screenshot could not be opened.</p>;
  if (!url) return <p className="text-slate-600">Loading the screenshot...</p>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block">
      <img src={url} alt="Screenshot of the payment, sent by the customer" loading="lazy" onError={() => setFailed(true)} className="max-h-96 max-w-full rounded-xl border border-sage-200" />
      <span className="mt-1 block text-xs underline">Open in full size</span>
    </a>
  );
}
