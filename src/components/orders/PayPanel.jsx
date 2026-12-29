import { useEffect, useRef, useState } from "react";
import { Copy, Download, ImagePlus, MessageCircle } from "lucide-react";
import QRCode from "qrcode";
import { publicFunction, publicRpc, publicUpload } from "../../lib/publicApi.js";
import { claimText, cleanAmount, cleanRef, money, waLink } from "../../lib/payments.js";
import { prepareImage, validateImageFile } from "../../utils/prepareImage.js";

// The customer's side of a payment: how to pay the store, and what to send afterwards.
// Nothing here can say "paid": it sends a claim, and the store checks its own account (migration 0040).

const SENTENCE = /^[A-Z][^<>]{3,160}\.$/;
const MAX_BYTES = 600 * 1024;
const input = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 py-3";
const clock = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** How to pay, and the form for afterwards. */
export function Pay({ order, token, first = "", onSent }) {
  const methods = order.pay.methods ?? [];
  const [chosen, setChosen] = useState(first || methods[0]?.id); // what the customer chose at checkout
  const method = methods.find((m) => m.id === chosen) ?? methods[0];
  const [picture, setPicture] = useState("");
  const [copied, setCopied] = useState(false);
  const qr = method?.qr ?? "";

  useEffect(() => {
    let cancelled = false;
    setPicture("");
    setCopied(false);
    if (qr) QRCode.toDataURL(qr, { width: 640, margin: 4 }).then((url) => !cancelled && setPicture(url), () => {});
    return () => { cancelled = true; };
  }, [qr, chosen]);

  if (!method) return null;
  return (
    <section className="space-y-5 rounded-2xl bg-white p-5 shadow-sm">
      <div className="space-y-3 text-center">
        <h2 className="text-lg font-bold">1. Pay {money(order.due)} to {order.store}</h2>
        {order.hold_until && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Your items are kept for you until <b>{clock(order.hold_until)}</b>. After that the order is cancelled, so please do not pay later than this.</p>}
        {methods.length > 1 && (
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">Way to pay</legend>
            {methods.map((m) => (
              <label key={m.id} className={"flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-slate-900 " + (m.id === method.id ? "border-slate-900 bg-slate-900 font-semibold text-white" : "border-slate-300")}>
                <input type="radio" name="method" className="sr-only" checked={m.id === method.id} onChange={() => setChosen(m.id)} />{m.name}
              </label>
            ))}
          </fieldset>
        )}
        {picture && <img src={picture} alt={"Payment QR of " + method.payee} className="mx-auto w-72 max-w-full" />}
        {method.payee && <p className="text-sm">To: <b>{method.payee}</b></p>}
        {(method.bank || method.branch) && <p className="text-sm">{[method.bank, method.branch].filter(Boolean).join(", ")}</p>}
        {method.account && (
          <p className="flex flex-wrap items-center justify-center gap-2 text-sm">
            <b className="break-all text-base">{method.account}</b>
            <button type="button" onClick={() => navigator.clipboard?.writeText(method.account).then(() => setCopied(true), () => {})} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 font-medium"><Copy className="h-4 w-4" aria-hidden="true" /> {copied ? "Copied" : "Copy"}</button>
          </p>
        )}
        {method.payee && <p className="text-xs text-slate-600">Check this name in your payment app before you pay.</p>}
        {picture && (
          <>
            <a href={picture} download={"pay-order-" + order.order_no + ".png"} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium"><Download className="h-4 w-4" aria-hidden="true" /> Save QR picture</a>
            <p className="text-xs text-slate-600">On this phone? Save the picture, then open it from the scan screen of your payment app.</p>
          </>
        )}
        {method.instructions && <p className="whitespace-pre-line rounded-lg bg-slate-100 p-3 text-sm">{method.instructions}</p>}
      </div>
      {order.tries_left > 0
        ? <ProofForm title="2. Tell the store you paid" order={order} token={token} method={method.id} onSent={onSent} />
        : <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">You sent payment details as often as this page allows. Please call or message the store about your payment.</p>}
    </section>
  );
}

/** Transaction number, amount and screenshot. */
export function ProofForm({ title, order, token, method = null, before = null, onSent }) {
  // Correcting a payment starts with what was sent.
  const [ref, setRef] = useState(before?.ref ?? "");
  const [amount, setAmount] = useState(/** @type {string | null} */ (before ? String(Number(before.amount)) : null));
  // Follows what is still to pay until the customer types something else.
  const shown = amount ?? String(Number(order.due));
  const [note, setNote] = useState("");
  const [file, setFile] = useState(/** @type {File | null} */ (null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // A picture that already arrived is not sent again when only the last step failed.
  const sent = useRef(/** @type {{ file: File, path: string } | null} */ (null));

  function choose(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const problem = validateImageFile(f);
    setError(problem);
    if (!problem) setFile(f);
  }

  async function upload(/** @type {File} */ f) {
    if (sent.current?.file === f) return sent.current.path;
    let blob = null;
    for (const size of [1600, 1100, 700]) {
      blob = await prepareImage(f, size);
      if (blob.size <= MAX_BYTES) break;
    }
    if (!blob || blob.size > MAX_BYTES) throw new Error("This picture is too large. Please choose a screenshot.");
    const path = token.toLowerCase() + "/" + crypto.randomUUID() + (blob.type === "image/webp" ? ".webp" : ".jpg");
    if (!(await publicUpload("payment-proofs", path, blob))) throw new Error("The picture could not be sent. Try again, or send only the transaction number.");
    sent.current = { file: f, path };
    return path;
  }

  async function send(e) {
    e.preventDefault();
    const value = cleanRef(ref);
    const paid = cleanAmount(shown);
    if (ref.trim() && !value) return setError("This does not look like a transaction number. It has 4 to 40 letters and digits.");
    if (!value && !file) return setError("Enter the transaction number or add a screenshot of the payment.");
    if (!paid) return setError("Enter the amount you paid.");
    setBusy(true);
    setError("");
    try {
      const proof = file ? await upload(file) : null;
      const { error: failed } = await publicRpc("submit_payment", { p_token: token, p_ref: value || null, p_amount: paid, p_method: method, p_note: note.trim(), p_proof: proof });
      if (failed) throw new Error(SENTENCE.test(failed.message) && failed.message !== "Network error." ? failed.message : "Could not send it. Please try again.");
      publicFunction("notify-enquiry", { order: token }); // the store's phone alert; nobody waits for it
      await onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send it. Please try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={send} className="space-y-3 border-t pt-4" noValidate>
      <h2 className="text-lg font-bold">{title}</h2>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Transaction number</span>
        <input className={input} value={ref} onChange={(e) => setRef(e.target.value)} maxLength={50} autoComplete="off" autoCapitalize="characters" />
        <span className="block text-xs text-slate-600">It is on the receipt in your payment app.</span>
      </label>
      <div>
        <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 px-4 py-3 text-sm font-medium focus-within:ring-2 focus-within:ring-slate-900">
          <ImagePlus className="h-5 w-5 shrink-0" aria-hidden="true" /> <span className="min-w-0 break-words">{file ? "Change picture" : "Add a screenshot of the payment"}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} disabled={busy} />
        </label>
        {file && <p className="mt-1 flex items-center justify-between gap-2 text-xs"><span className="min-w-0 truncate">{file.name}</span><button type="button" onClick={() => setFile(null)} className="min-h-11 shrink-0 underline">Remove</button></p>}
      </div>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Amount you paid (Rs.)</span>
        <input className={input} value={shown} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" maxLength={12} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Note (optional)</span>
        <input className={input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className="min-h-12 w-full rounded-xl bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Sending..." : "I have paid"}</button>
      <p className="text-center text-xs text-slate-600">You pay the store directly. NIRMAAN does not handle the money. Only the store sees your screenshot.</p>
    </form>
  );
}

/** What the customer sent and what became of it. */
export function Claim({ order, token, name, onSent }) {
  const [again, setAgain] = useState(false);
  const c = order.claim;
  const link = waLink(order.whatsapp, claimText({ store: order.store, orderNo: order.order_no, name, amount: c.amount, ref: c.ref, method: c.method }));
  return (
    <section className="space-y-3 rounded-2xl bg-white p-5 text-sm shadow-sm">
      <h2 className="font-bold">What you sent</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-slate-600">Amount</dt><dd>{money(c.amount)}</dd>
        {c.method && <><dt className="text-slate-600">Paid with</dt><dd>{c.method}</dd></>}
        {c.ref && <><dt className="text-slate-600">Transaction number</dt><dd className="break-all">{c.ref}</dd></>}
        <dt className="text-slate-600">Screenshot</dt><dd>{c.picture ? "Sent" : "None"}</dd>
      </dl>
      {link && (
        <>
          <a href={link} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0f7a43] px-4 py-3 font-semibold text-white"><MessageCircle className="h-5 w-5" aria-hidden="true" /> Tell the store on WhatsApp</a>
          <p className="text-xs text-slate-600">This opens WhatsApp with the text ready. A message or screenshot does not confirm the payment: the store still checks its account.</p>
        </>
      )}
      {order.tries_left > 0 && order.status !== "cancelled" && !again && <button type="button" onClick={() => setAgain(true)} className="min-h-11 underline">Something wrong? Send it again</button>}
      {again && order.status !== "cancelled" && <ProofForm title="Send it again" before={c} order={order} token={token} onSent={async () => { await onSent(); setAgain(false); }} />}
    </section>
  );
}
