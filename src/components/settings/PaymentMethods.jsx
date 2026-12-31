import { AnimatePresence } from "motion/react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "../../lib/supabase.js";
import { EMPTY_METHOD, METHOD_KINDS, checkMethod, qrWarning, readQr } from "../../lib/payments.js";
import { Badge, Field, fieldClass } from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import Modal from "../ui/Modal.jsx";
import Switch from "../ui/Switch.jsx";

/** The accounts and QR codes that customers can pay to. Only the owner changes them; the database checks that. */
export default function PaymentMethods({ business, methods, onChanged }) {
  const [editing, setEditing] = useState(/** @type {any} */ (null));
  const [error, setError] = useState("");

  async function remove(method) {
    if (!window.confirm(`Remove "${method.name}"? Customers can no longer pay this way.`)) return;
    const { error: failed } = await supabase.rpc("delete_payment_method", { p_id: method.id });
    setError(failed?.message ?? "");
    if (!failed) onChanged();
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Ways to pay</h3>
      {methods.length === 0 && <p className="text-sm text-slate-600">None yet. Add your eSewa, Khalti, bank account or payment QR.</p>}
      <ul className="space-y-2">
        {methods.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-200 p-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium">{m.name} {m.is_default && <Badge tone="good">Shown first</Badge>} {!m.is_on && <Badge>Off</Badge>}</p>
              <p className="break-words text-xs text-slate-600">{[m.payee_name, m.bank_name, m.account_no, m.qr_text && "with QR"].filter(Boolean).join(" · ") || m.instructions}</p>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" onClick={() => setEditing(m)} aria-label={"Change " + m.name}>Change</Button>
              <Button variant="ghost" onClick={() => remove(m)} aria-label={"Remove " + m.name}>Remove</Button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {methods.length < 10 && <Button variant="secondary" onClick={() => setEditing(EMPTY_METHOD)}>Add a way to pay</Button>}
      <AnimatePresence>{editing && <MethodForm key="form" business={business} method={editing} onClose={() => setEditing(null)} onSaved={(saved) => { setEditing(null); setError(""); onChanged(editing.id ? null : saved); }} />}</AnimatePresence>
    </div>
  );
}

function MethodForm({ business, method, onClose, onSaved }) {
  const [form, setForm] = useState(method);
  const [picture, setPicture] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch) => { setError(""); setForm((f) => ({ ...f, ...patch })); };
  const field = (key) => ({ className: fieldClass, value: form[key], onChange: (e) => set({ [key]: e.target.value }) });
  const manual = form.kind === "manual";
  const warning = qrWarning(form.qr_text);

  useEffect(() => {
    let cancelled = false;
    if (!form.qr_text) return setPicture("");
    QRCode.toDataURL(form.qr_text, { width: 360, margin: 4 }).then((url) => !cancelled && setPicture(url), () => !cancelled && setPicture(""));
    return () => { cancelled = true; };
  }, [form.qr_text]);

  async function chooseQr(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      set({ qr_text: await readQr(file) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read this picture.");
    }
    setBusy(false);
  }

  async function save(e) {
    e.preventDefault();
    const checked = checkMethod(form);
    if (checked.ok === false) return setError(checked.error);
    setBusy(true);
    const { error: failed } = await supabase.rpc("save_payment_method", { p_business: business.id, p_id: method.id ?? null, p_data: checked.value });
    setBusy(false);
    if (failed) return setError(failed.message);
    onSaved(checked.value);
  }

  return (
    <Modal title={method.id ? "Change " + method.name : "Add a way to pay"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Kind">
          {(p) => (
            <select {...p} className={fieldClass} value={form.kind} onChange={(e) => {
              const old = METHOD_KINDS[form.kind].name;
              set({ kind: e.target.value, ...(!form.name || form.name === old ? { name: METHOD_KINDS[e.target.value].name } : {}) });
            }}>
              {Object.entries(METHOD_KINDS).map(([id, k]) => <option key={id} value={id}>{k.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="Name customers see">{(p) => <input {...p} {...field("name")} maxLength={40} />}</Field>
        {!manual && (
          <>
            <Field label="Account name" hint="Exactly as customers see it when they pay, so they know it is you.">{(p) => <input {...p} {...field("payee_name")} maxLength={80} />}</Field>
            {form.kind !== "qr" && <Field label={METHOD_KINDS[form.kind].account}>{(p) => <input {...p} {...field("account_no")} maxLength={60} autoComplete="off" />}</Field>}
            {form.kind === "bank" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Bank">{(p) => <input {...p} {...field("bank_name")} maxLength={80} />}</Field>
                <Field label="Bank branch (optional)">{(p) => <input {...p} {...field("bank_branch")} maxLength={80} />}</Field>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4">
              {picture && <img src={picture} alt="Your payment QR" className="h-36 w-36 rounded-lg bg-white" />}
              <div className="space-y-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-medium ring-1 ring-sage-300 focus-within:ring-2 focus-within:ring-forest-700 hover:bg-sage-100">
                  {form.qr_text ? "Change QR picture" : "Choose QR picture"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseQr} disabled={busy} />
                </label>
                {form.qr_text && form.kind !== "qr" && <button type="button" onClick={() => set({ qr_text: "" })} className="ml-2 min-h-11 text-sm underline">Without QR</button>}
                <p className="text-xs text-slate-500">{form.qr_text ? "Scan this picture with your own phone to check it is yours." : "A screenshot or photo of your shop's payment QR."}</p>
              </div>
            </div>
            {warning && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-800">{warning}</p>}
          </>
        )}
        <Field label={manual ? "How the customer pays" : "Message for customers (optional)"}>
          {(p) => <textarea {...p} {...field("instructions")} rows={2} maxLength={300} placeholder={manual ? "" : "For example: write your order number in the remarks"} />}
        </Field>
        <Switch label="Customers can use this" on={form.is_on} onChange={(is_on) => set({ is_on })} />
        <Switch label="Show this one first" on={form.is_default} onChange={(is_default) => set({ is_default })} />
        <p className="text-xs text-slate-500">Never write a PIN, password or secret key here. Customers see everything on this form.</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <Button type="submit" loading={busy} className="w-full">Save</Button>
      </form>
    </Modal>
  );
}
