import { AnimatePresence } from "motion/react";
import { Enter } from "../components/ui/motion.jsx";
import Tabs from "../components/ui/Tabs.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { ListSkeleton, PageSkeleton } from "../components/ui/Skeleton.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { unlessSame } from "../lib/same.js";
import { useShell, useWhileShown } from "../contexts/ShellContext.js";
import { MessageCircle, Phone } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { ORDER_STATUS, PAYMENT_STATUS, amountDue, askText, money, waLink } from "../lib/payments.js";
import { usePaymentRights } from "../lib/usePaymentRights.js";
import { hasModule } from "../platform/registry.js";
import { Badge, Card } from "../components/ui/Card.jsx";
import Button from "../components/ui/Button.jsx";
import CounterPayments from "../components/orders/CounterPayments.jsx";
import { PaymentHistory, Proof, ReceiveDialog, RejectDialog, VerifyDialog } from "../components/orders/PaymentDialogs.jsx";

// Payments that customers sent for website orders. A person compares each one with the business's own account.

const PAGE = 20;
const ORDER = "id, order_no, customer_name, customer_phone, total, status, payment_method, payment_status, paid_amount, refunded_amount, refund_off, paid_at, created_at, order_items(name, quantity, line_total)";
const SENT = "id, claimed_amount, verified_amount, method_name, ref, note, proof_path, status, reason, decided_by_name, decided_at, created_at";
const CLAIM = `${SENT}, order:orders!inner(${ORDER})`;
// Confirmed money, whether the customer reported it or the team wrote it down. A refund is a negative row.
const PAID = `id, amount, method, note, created_by_name, received_at, order:orders!inner(${ORDER}), claim:payment_submissions(${SENT})`;
const TABS = { check: "To check", waiting: "Waiting", confirmed: "Confirmed", rejected: "Rejected" };
// Money from the counter and the tables is the whole income, so only the owner and admins get this list.
const COUNTER = { counter: "Counter and tables" };
const EMPTY = {
  check: "Nothing to check. When a customer sends a payment, it appears here.",
  waiting: "No order is waiting for its payment.",
  confirmed: "No confirmed payments yet.",
  rejected: "No rejected payments.",
};

/** Every list is one request: the claims (or orders) of one page with their items. One row more tells whether there is a next page. */
function ask(tab, businessId, page) {
  const from = page * PAGE;
  if (tab === "waiting") {
    return supabase.from("orders").select(ORDER).eq("business_id", businessId).in("payment_status", ["unpaid", "payment_rejected", "partially_paid", "refunded"])
      .in("status", ["awaiting_payment", "new", "confirmed", "preparing", "ready", "delivered"]).in("payment_method", ["qr", "whatsapp"]).is("paid_at", null)
      .order("created_at", { ascending: false }).range(from, from + PAGE);
  }
  if (tab === "confirmed") return supabase.from("order_payments").select(PAID).eq("business_id", businessId).order("received_at", { ascending: false }).range(from, from + PAGE);
  const query = supabase.from("payment_submissions").select(CLAIM).eq("business_id", businessId);
  if (tab === "check") return query.in("status", ["sent", "checking"]).order("created_at").range(from, from + PAGE);
  return query.eq("status", "rejected").order("created_at", { ascending: false }).range(from, from + PAGE);
}

export default function Payments() {
  const { business, role, ready } = useShell();
  const allowed = usePaymentRights(business, role);
  const whileShown = useWhileShown();
  const [params, setParams] = useSearchParams();
  const wanted = params.get("tab") ?? "";
  const isAdmin = role === "owner" || role === "admin";
  const tabs = isAdmin && hasModule(business, "core.customers") ? { ...TABS, ...COUNTER } : TABS;
  const tab = Object.hasOwn(tabs, wanted) ? wanted : "check";
  const counter = tab === "counter";
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState("");
  const [dialog, setDialog] = useState(/** @type {{ kind: string, order: any, claim?: any } | null} */ (null));
  const latest = useRef(0);
  const businessId = business?.id;

  const load = useCallback(async () => {
    if (!businessId || !allowed || counter) return;
    const mine = ++latest.current;
    const { data, error: failed } = await ask(tab, businessId, page);
    if (mine !== latest.current) return; // another tab or page was chosen meanwhile
    if (failed) return setError("Could not load the payments. Please try again.");
    setError("");
    setRows(unlessSame(data.map((/** @type {any} */ row) => (tab === "waiting" ? { id: row.id, order: row, claim: null } : tab === "confirmed" ? { id: row.id, order: row.order, claim: row.claim, paid: row } : { id: row.id, order: row.order, claim: row }))));
  }, [businessId, allowed, counter, tab, page]);

  const listed = useRef("");
  useEffect(() => {
    // Coming back to the same list keeps it on screen while it is read again.
    const list = [businessId, tab, page].join(" ");
    if (listed.current !== list) setRows(null);
    listed.current = list;
    load();
  }, [load, businessId, tab, page]);

  // New payments: when the person comes back to this tab, and once a minute while the list to check is open.
  useEffect(() => whileShown(() => document.visibilityState === "visible" && load(), tab === "check" ? 60000 : undefined), [load, tab, whileShown]);

  function choose(id) {
    setPage(0);
    setOpenId("");
    setParams(id === "check" ? {} : { tab: id }, { replace: true });
  }

  function done() {
    setDialog(null);
    setOpenId("");
    load();
    window.dispatchEvent(new Event("nirmaan:recount"));
  }

  if (!ready) return <PageSkeleton />;
  if (!business) return <div className="p-6"><p>Create your business first.</p><Link to="/dashboard" className="underline">Go to dashboard</Link></div>;
  if (!hasModule(business, "commerce.orders")) return <p className="p-6 text-sm text-slate-600">Online orders are not switched on for this business. The owner can change this in Settings, under &quot;What you use&quot;.</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Payments" text={counter ? "Money your team took at the counter and at the tables, and credit that was paid back." : "Compare what customers sent with your own payment app or bank account. Only confirmed payments count as sales."} />
      {allowed === false && <Card><p className="text-sm">Only the owner and admins check payments in this business.</p></Card>}
      {allowed && (
        <>
          <Tabs label="Show" items={Object.entries(tabs)} value={tab} onChange={choose} />
          {counter && <CounterPayments business={business} />}
          {!counter && error && <p role="alert" className="text-sm text-red-600">{error} <button type="button" onClick={load} className="min-h-11 underline">Try again</button></p>}
          {!counter && !rows && !error && <ListSkeleton />}
          {!counter && rows?.length === 0 && <Card><p className="text-sm text-slate-600">{page > 0 ? "Nothing more here." : EMPTY[tab]}</p></Card>}
          <ul className="space-y-3">
            {(counter ? [] : rows ?? []).slice(0, PAGE).map(({ id, order, claim, paid }, i) => (
              <Enter as="li" i={i} key={id}>
                <Row order={order} claim={claim} paid={paid} open={openId === id} onToggle={() => setOpenId((o) => (o === id ? "" : id))} onDialog={(kind) => setDialog({ kind, order, claim })} />
              </Enter>
            ))}
          </ul>
          {!counter && (page > 0 || (rows?.length ?? 0) > PAGE) && (
            <div className="flex justify-between">
              <Button variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Back</Button>
              <Button variant="secondary" disabled={(rows?.length ?? 0) <= PAGE} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
      <AnimatePresence>
      {dialog?.kind === "verify" && <VerifyDialog key="verify" order={dialog.order} claim={dialog.claim} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "reject" && <RejectDialog key="reject" order={dialog.order} claim={dialog.claim} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "receive" && <ReceiveDialog key="receive" order={dialog.order} onClose={() => setDialog(null)} onDone={done} />}
      </AnimatePresence>
    </div>
  );
}

const CLAIM_BADGE = { sent: ["New", "warn"], checking: ["Being checked", "warn"], accepted: ["Confirmed", "good"], rejected: ["Rejected", "bad"] };

function Row({ order, claim, paid = null, open, onToggle, onDialog }) {
  const back = paid && Number(paid.amount) < 0;
  const [label, tone] = back ? ["Given back", "neutral"] : paid ? CLAIM_BADGE.accepted : claim ? CLAIM_BADGE[claim.status] : [PAYMENT_STATUS[order.payment_status].name, PAYMENT_STATUS[order.payment_status].tone];
  const pending = claim && ["sent", "checking"].includes(claim.status);
  const cancelled = order.status === "cancelled";
  const due = amountDue(order);
  const claimId = claim?.id;
  const claimStatus = claim?.status;

  // The customer's page then says that the store is looking.
  useEffect(() => {
    if (open && claimStatus === "sent") supabase.rpc("start_payment_check", { p_submission: claimId }).then(() => {}, () => {});
  }, [open, claimId, claimStatus]);

  // Asking for proof makes sense only while something is open.
  const asking = !paid && (pending || (due > 0 && !cancelled));
  const whatsapp = asking && waLink(order.customer_phone, askText(order, claim ? claim.claimed_amount : due));
  const how = paid && !claim ? (paid.method === "cash" ? "Cash" : "Bank or wallet") + (paid.note ? " · " + paid.note : "") : "";
  return (
    <Card className="!p-0">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start justify-between gap-3 rounded-2xl p-4 text-left hover:bg-sage-50">
        <span className="min-w-0">
          <span className="block font-semibold">Order #{order.order_no} · {order.customer_name}</span>
          <span className="block text-sm text-slate-600">{how || (claim ? [claim.method_name, claim.ref].filter(Boolean).join(" · ") || "Screenshot only" : "Total " + money(order.total))}</span>
          <span className="block text-xs text-slate-600">{new Date(paid ? paid.received_at : (claim ?? order).created_at).toLocaleString()}</span>
        </span>
        <span className="shrink-0 space-y-1 text-right">
          <span className="block font-bold">{money(paid ? Math.abs(paid.amount) : claim ? claim.claimed_amount : due)}</span>
          <Badge tone={tone}>{label}</Badge>
          <span className={"block rounded-full px-2.5 py-0.5 text-center text-xs font-medium " + ORDER_STATUS[order.status]?.style}>Order: {ORDER_STATUS[order.status]?.name ?? order.status}</span>
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-sage-200 p-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {claim && <><dt className="text-slate-600">Customer says</dt><dd>{money(claim.claimed_amount)}{claim.method_name && " with " + claim.method_name}</dd></>}
            {claim?.ref && <><dt className="text-slate-600">Transaction number</dt><dd className="break-all font-semibold">{claim.ref}</dd></>}
            {claim?.note && <><dt className="text-slate-600">Note</dt><dd className="break-words">{claim.note}</dd></>}
            {paid && !claim && <><dt className="text-slate-600">Written down</dt><dd>{[paid.created_by_name, new Date(paid.received_at).toLocaleString()].filter(Boolean).join(" · ")}</dd></>}
            <dt className="text-slate-600">Order total</dt><dd>{money(order.total)}</dd>
            {Number(order.paid_amount) > 0 && <><dt className="text-slate-600">Paid so far</dt><dd>{money(order.paid_amount)}</dd></>}
            {Number(order.refunded_amount) > 0 && <><dt className="text-slate-600">Given back</dt><dd>{money(order.refunded_amount)}</dd></>}
            {due > 0 && !cancelled && <><dt className="text-slate-600">Still to pay</dt><dd className="font-semibold">{money(due)}</dd></>}
            <dt className="text-slate-600">Phone</dt><dd>{order.customer_phone}</dd>
            {claim?.decided_at && <><dt className="text-slate-600">{claim.status === "accepted" ? "Confirmed" : "Rejected"}</dt><dd>{[claim.decided_by_name, new Date(claim.decided_at).toLocaleString()].filter(Boolean).join(" · ")}</dd></>}
            {claim?.reason && <><dt className="text-slate-600">Reason</dt><dd className="break-words">{claim.reason}</dd></>}
          </dl>
          <ul className="space-y-1 rounded-xl bg-sage-50 p-3">
            {order.order_items.map((it, i) => <li key={i} className="flex justify-between gap-3"><span>{it.quantity} x {it.name}</span><span>{money(it.line_total)}</span></li>)}
          </ul>
          {pending && cancelled && <p className="rounded-lg bg-red-50 p-3 text-red-800">This order is cancelled, so its payment cannot be confirmed. Reject it and tell the customer why. If the money arrived, give it back.</p>}
          {pending && !cancelled && Number(claim.claimed_amount) !== due && <p className="rounded-lg bg-amber-100 p-3 text-amber-800">The customer&apos;s amount is not the same as what is still to pay.</p>}
          {claim?.proof_path && <Proof path={claim.proof_path} />}
          <div className="flex flex-wrap gap-2">
            {pending && !cancelled && <Button onClick={() => onDialog("verify")}>Confirm payment</Button>}
            {pending && <Button variant="secondary" onClick={() => onDialog("reject")}>Reject</Button>}
            {!claim && !paid && due > 0 && <Button onClick={() => onDialog("receive")}>Payment received</Button>}
            {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sage-300 px-4 font-semibold hover:bg-sage-100"><MessageCircle className="h-4 w-4" aria-hidden="true" /> Ask on WhatsApp</a>}
            <a href={"tel:" + order.customer_phone.replace(/[^0-9+]/g, "")} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sage-300 px-4 font-semibold hover:bg-sage-100"><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>
          </div>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">History</summary>
            <PaymentHistory orderId={order.id} />
          </details>
        </div>
      )}
    </Card>
  );
}
