import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "../../lib/supabase.js";
import { checkPaymentSettings, qrWarning, readQr } from "../../lib/payments.js";
import { Card, Field, fieldClass } from "../ui/Card.jsx";

const EMPTY = { cod_on: true, qr_on: false, qr_text: "", payee_name: "", instructions: "" };

/** How customers may pay for website orders. Only the owner can change it (migration 0025): the QR decides where money goes. */
export default function PaymentCard({ business, role }) {
  const [form, setForm] = useState(EMPTY);
  const [exists, setExists] = useState(false);
  const [state, setState] = useState("loading");
  const [picture, setPicture] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ bad: false, text: "" });
  const owner = role === "owner";

  useEffect(() => {
    let cancelled = false;
    supabase.from("payment_settings").select("cod_on, qr_on, qr_text, payee_name, instructions").eq("business_id", business.id).maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (data) setForm(data);
        setExists(Boolean(data));
        setState(error ? "failed" : "ready");
      });
    return () => {
      cancelled = true;
    };
  }, [business.id]);

  useEffect(() => {
    let cancelled = false;
    if (!form.qr_text) return setPicture("");
    QRCode.toDataURL(form.qr_text, { width: 360, margin: 4 }).then((url) => !cancelled && setPicture(url), () => !cancelled && setPicture(""));
    return () => {
      cancelled = true;
    };
  }, [form.qr_text]);

  const set = (patch) => {
    setMessage({ bad: false, text: "" });
    setForm((f) => ({ ...f, ...patch }));
  };

  async function chooseQr(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      set({ qr_text: await readQr(file) });
      setMessage({ bad: false, text: "QR read. Scan the picture below with your own phone to check it is yours, then save." });
    } catch (err) {
      setMessage({ bad: true, text: err instanceof Error ? err.message : "Could not read this picture." });
    }
    setBusy(false);
  }

  async function save(e) {
    e.preventDefault();
    const checked = checkPaymentSettings(form);
    if (!checked.ok) return setMessage({ bad: true, text: checked.error });
    setBusy(true);
    const table = supabase.from("payment_settings");
    const { data, error } = exists
      ? await table.update({ ...checked.value, updated_at: new Date().toISOString() }).eq("business_id", business.id).select("business_id")
      : await table.insert({ ...checked.value, business_id: business.id }).select("business_id");
    setBusy(false);
    if (error || !data?.length) return setMessage({ bad: true, text: "Could not save. Please try again." });
    setExists(true);
    setMessage({ bad: false, text: "Saved. Your website checkout uses this now." });
  }

  if (state === "loading") return null;
  const warning = qrWarning(form.qr_text);

  return (
    <Card>
      <h2 className="font-semibold">Payments for website orders</h2>
      {state === "failed" && <p className="mt-2 text-sm text-red-600">Could not load your payment options. Please reload the page.</p>}
      {state === "ready" && !owner && (
        <p className="mt-2 text-sm text-slate-600">
          Customers can pay by {[form.cod_on && "agreeing with you on WhatsApp", form.qr_on && "QR before you prepare the order"].filter(Boolean).join(" or ")}. Only the owner can change this.
        </p>
      )}
      {state === "ready" && owner && (
        <form onSubmit={save} className="mt-3 space-y-5">
          <p className="text-sm text-slate-600">Every website order waits until you or your staff mark it paid. Only then is it confirmed.</p>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={form.cod_on} onChange={(e) => set({ cod_on: e.target.checked })} />
            <span><span className="block text-sm font-medium">Order on WhatsApp</span><span className="block text-xs text-slate-500">The customer sends you the order on WhatsApp. Once you agree, mark it paid.</span></span>
          </label>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={form.qr_on} onChange={(e) => set({ qr_on: e.target.checked })} />
            <span><span className="block text-sm font-medium">Pay first with my QR</span><span className="block text-xs text-slate-500">The customer pays you directly and types the transaction number. You check your own eSewa, Khalti or bank app, then confirm.</span></span>
          </label>

          {form.qr_on && (
            <div className="space-y-4 rounded-xl border border-sage-200 p-4">
              <div className="flex flex-wrap items-center gap-4">
                {picture && <img src={picture} alt="Your payment QR" className="h-40 w-40 rounded-lg bg-white" />}
                <div className="space-y-2">
                  <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-medium ring-1 ring-sage-300 focus-within:ring-2 focus-within:ring-forest-700 hover:bg-sage-100">
                    {form.qr_text ? "Change QR picture" : "Choose QR picture"}
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseQr} disabled={busy} />
                  </label>
                  <p className="text-xs text-slate-500">A screenshot or photo of your shop&apos;s payment QR.</p>
                </div>
              </div>
              {warning && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-800">{warning}</p>}
              <Field label="Account name" hint="Exactly as customers see it when they pay, so they know it is you.">
                {(p) => <input {...p} className={fieldClass} maxLength={80} value={form.payee_name} onChange={(e) => set({ payee_name: e.target.value })} />}
              </Field>
              <Field label="Message for customers (optional)">
                {(p) => <input {...p} className={fieldClass} maxLength={200} placeholder="For example: write your order number in the remarks" value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} />}
              </Field>
              <p className="text-xs text-slate-500">NIRMAAN never touches your money and cannot see if a payment arrived. Always check your own app, not a screenshot from the customer.</p>
            </div>
          )}
          {message.text && <p role={message.bad ? "alert" : "status"} className={"text-sm " + (message.bad ? "text-red-600" : "text-green-700")}>{message.text}</p>}
          <button disabled={busy} className="min-h-11 rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">{busy ? "Please wait..." : "Save payment options"}</button>
        </form>
      )}
    </Card>
  );
}
