import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { checkPaymentSettings } from "../../lib/payments.js";
import { Card, Field, fieldClass } from "../ui/Card.jsx";
import Switch from "../ui/Switch.jsx";
import PaymentMethods from "./PaymentMethods.jsx";

const EMPTY = { cod_on: true, qr_on: false, whatsapp: "", staff_confirm: true };
const METHOD_FIELDS = "id, kind, name, payee_name, account_no, bank_name, bank_branch, qr_text, instructions, is_on, is_default";

/** How customers may pay for website orders. Only the owner can change it (migrations 0025 and 0040): it decides where money goes. */
export default function PaymentCard({ business, role }) {
  const [form, setForm] = useState(EMPTY);
  const [methods, setMethods] = useState(/** @type {any[]} */ ([]));
  const [exists, setExists] = useState(false);
  const [state, setState] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ bad: false, text: "" });
  const [live, setLive] = useState(false); // "Pay first" as it is saved, not as the switch below stands
  const owner = role === "owner";
  const card = useRef(/** @type {HTMLDivElement | null} */ (null));
  const wanted = useLocation().hash === "#payments";

  // The Overview links here, and this card is far down a long page.
  useEffect(() => {
    if (wanted && state !== "loading") card.current?.scrollIntoView?.({ block: "start" });
  }, [wanted, state]);

  const loadMethods = useCallback(async () => {
    const { data, error } = await supabase.from("payment_methods").select(METHOD_FIELDS).eq("business_id", business.id).order("created_at");
    if (data) setMethods(data);
    return error;
  }, [business.id]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from("payment_settings").select("cod_on, qr_on, whatsapp, staff_confirm").eq("business_id", business.id).maybeSingle(),
      loadMethods(),
    ]).then(([{ data, error }, failed]) => {
      if (cancelled) return;
      if (data) setForm(data);
      setExists(Boolean(data));
      setLive(Boolean(data?.qr_on));
      setState(error || failed ? "failed" : "ready");
    });
    return () => { cancelled = true; };
  }, [business.id, loadMethods]);

  const set = (patch) => {
    setMessage({ bad: false, text: "" });
    setForm((f) => ({ ...f, ...patch }));
  };

  async function save(e) {
    e.preventDefault();
    const checked = checkPaymentSettings(form, methods.filter((m) => m.is_on).length);
    if (checked.ok === false) return setMessage({ bad: true, text: checked.error });
    setBusy(true);
    const table = supabase.from("payment_settings");
    const { data, error } = exists
      ? await table.update({ ...checked.value, updated_at: new Date().toISOString() }).eq("business_id", business.id).select("business_id")
      : await table.insert({ ...checked.value, business_id: business.id }).select("business_id");
    setBusy(false);
    if (error || !data?.length) return setMessage({ bad: true, text: "Could not save. Please try again." });
    setExists(true);
    setLive(checked.value.qr_on);
    setMessage({ bad: false, text: "Saved. Your website checkout uses this now." });
  }

  /** Only this switch: other changes on the form that are not saved yet stay as they are. */
  async function payFirst(name) {
    setBusy(true);
    const table = supabase.from("payment_settings");
    const { data, error } = exists
      ? await table.update({ qr_on: true, updated_at: new Date().toISOString() }).eq("business_id", business.id).select("business_id")
      : await table.insert({ qr_on: true, business_id: business.id }).select("business_id");
    setBusy(false);
    if (error || !data?.length) return setMessage({ bad: true, text: "Your way to pay is saved, but customers do not see it yet. Turn on Pay first and save." });
    setExists(true);
    setLive(true);
    setForm((f) => ({ ...f, qr_on: true }));
    setMessage({ bad: false, text: `Customers can now ${name ? "choose " + name : "pay first"} at checkout.` });
  }

  // The first way to pay is there to be used, so it goes to the checkout at once.
  async function changed(added) {
    const first = methods.length === 0;
    await loadMethods();
    if (added && first && added.is_on && !live) await payFirst(added.name);
  }

  if (state === "loading") return null;

  return (
    <div ref={card} className="scroll-mt-24">
    <Card>
      <h2 className="font-semibold">Payments for website orders</h2>
      {state === "failed" && <p className="mt-2 text-sm text-red-600">Could not load your payment options. Please reload the page.</p>}
      {state === "ready" && !owner && (
        <p className="mt-2 text-sm text-slate-600">
          Customers can pay by {[form.cod_on && "agreeing with you on WhatsApp", form.qr_on && "paying you before you prepare the order (" + methods.filter((m) => m.is_on).map((m) => m.name).join(", ") + ")"].filter(Boolean).join(" or ")}. Only the owner can change this.
        </p>
      )}
      {state === "ready" && owner && (
        <div className="mt-3 space-y-5">
          <p className="text-sm text-slate-600">Every website order waits until your team confirms the payment. Customers pay you directly: NIRMAAN never touches your money and cannot see if a payment arrived, so always check your own app.</p>
          <PaymentMethods business={business} methods={methods} onChanged={changed} />
          {!live && methods.some((m) => m.is_on) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 p-3 text-sm text-amber-800">
              <span>Customers do not see these ways to pay yet.</span>
              <button type="button" disabled={busy} onClick={() => payFirst("")} className="min-h-11 rounded-xl px-4 font-semibold underline disabled:opacity-50">Show them at checkout</button>
            </div>
          )}
          <form onSubmit={save} className="space-y-3 border-t border-sage-200 pt-4">
            <Switch label="Pay first" text="The customer pays with one of the ways above and sends you the transaction number or a screenshot." on={form.qr_on} onChange={(qr_on) => set({ qr_on })} />
            <Switch label="Order on WhatsApp" text="The customer sends you the order on WhatsApp. Once you agree, mark it paid." on={form.cod_on} onChange={(cod_on) => set({ cod_on })} />
            <Switch label="Staff can confirm payments" text="Off: only you and your admins can confirm or reject payments." on={form.staff_confirm} onChange={(staff_confirm) => set({ staff_confirm })} />
            <Field label="WhatsApp number for payments (optional)" hint="Empty: the number on your website is used.">
              {(p) => <input {...p} type="tel" className={fieldClass} maxLength={20} value={form.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} />}
            </Field>
            {message.text && <p role={message.bad ? "alert" : "status"} className={"text-sm " + (message.bad ? "text-red-600" : "text-green-700")}>{message.text}</p>}
            <button disabled={busy} className="min-h-11 rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">{busy ? "Please wait..." : "Save payment options"}</button>
          </form>
        </div>
      )}
    </Card>
    </div>
  );
}
