import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { EMPTY_DETAILS, ENTITY_TYPES, PROVINCES, checkDetails, missingForPayments, missingForSite } from "../../lib/businessDetails.js";

const input = "w-full rounded-xl border border-sage-300 bg-cream px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";

function Ready({ title, missing }) {
  return (
    <p className="text-sm">
      <b>{title}:</b>{" "}
      {missing.length ? "still missing " + missing.join(", ") + "." : <span className="inline-flex items-center gap-1 text-green-700"><CircleCheck className="h-4 w-4" aria-hidden="true" /> all filled in</span>}
    </p>
  );
}

// Registration, PAN and contact details. For the owner and admins; the rest of the team does not see them.
export default function BusinessDetailsCard({ business }) {
  const [form, setForm] = useState(EMPTY_DETAILS);
  const [state, setState] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);

  useEffect(() => {
    supabase.from("business_details").select("*").eq("business_id", business.id).maybeSingle().then(({ data, error }) => {
      if (error) return setState("error");
      if (data) setForm({ ...EMPTY_DETAILS, ...data });
      setState("ready");
    });
  }, [business.id]);

  function say(text, isBad) {
    setNote(text);
    setBad(isBad);
  }

  async function save(e) {
    e.preventDefault();
    const checked = checkDetails(form);
    if (checked.ok === false) return say(checked.error, true);
    setBusy(true);
    const { error } = await supabase.from("business_details").upsert({ ...checked.data, business_id: business.id, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return say("Could not save: " + error.message, true);
    setForm(checked.data);
    say("Saved.", false);
  }

  const set = (key, value) => {
    setNote("");
    setForm((f) => ({ ...f, [key]: value }));
  };
  const field = (key, label, more = {}) => (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
      <input className={input} value={form[key]} onChange={(e) => set(key, e.target.value)} {...more} />
    </label>
  );
  const pick = (key, label, options) => (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
      <select className={input} value={form[key]} onChange={(e) => set(key, e.target.value)}>
        <option value="">Choose...</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );
  const tick = (key, label) => (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" className="h-5 w-5 shrink-0" checked={form[key]} onChange={(e) => set(key, e.target.checked)} /> {label}
    </label>
  );
  const group = "grid gap-4 border-t border-sage-200 pt-5 sm:grid-cols-2";

  return (
    <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
      <h2 className="font-semibold">Official details</h2>
      <p className="mt-1 text-sm text-slate-600">What payment companies ask for, and what online sellers in Nepal show their customers. Fill in what you have. Only the owner and admins see this page.</p>
      {state === "loading" && <p className="mt-4 text-sm text-slate-500">Loading...</p>}
      {state === "error" && <p role="alert" className="mt-4 text-sm text-red-600">Could not load these details. Please try again later.</p>}
      {state === "ready" && (
        <form onSubmit={save} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {field("legal_name", "Registered name", { maxLength: 150, placeholder: "As on your certificate" })}
            {pick("entity_type", "Kind of business", ENTITY_TYPES)}
            {field("registration_no", "Registration number", { maxLength: 60 })}
            {field("registered_with", "Registered with", { maxLength: 100, placeholder: "For example Company Registrar" })}
            {field("pan_no", "PAN or VAT number", { inputMode: "numeric", maxLength: 12, placeholder: "9 digits" })}
            {field("licence_no", "Licence number (if your work needs one)", { maxLength: 60 })}
            {field("listing_no", "E-commerce listing number (if you have it)", { maxLength: 60 })}
            <div className="flex items-end">{tick("vat_registered", "VAT registered")}</div>
          </div>
          <div className={group}>
            {pick("province", "Province", PROVINCES.map((p) => ({ id: p, name: p })))}
            {field("district", "District", { maxLength: 60 })}
            <div className="sm:col-span-2">{field("local_address", "Municipality, ward and street", { maxLength: 200, placeholder: "For example Lalitpur 5, Kumaripati" })}</div>
          </div>
          <fieldset className={group}>
            <legend className="float-left mb-3 w-full text-sm font-semibold sm:col-span-2">Contact person (never shown to visitors)</legend>
            {field("contact_name", "Full name", { maxLength: 100 })}
            {field("contact_role", "Position", { maxLength: 60, placeholder: "For example Owner" })}
            {field("contact_phone", "Contact phone", { type: "tel", maxLength: 20 })}
            {field("contact_email", "Contact email", { type: "email", maxLength: 100 })}
          </fieldset>
          <fieldset className={group}>
            <legend className="float-left mb-3 w-full text-sm font-semibold sm:col-span-2">For customer complaints</legend>
            <div className="sm:col-span-2">{field("complaint_name", "Who answers", { maxLength: 100 })}</div>
            {field("complaint_phone", "Complaint phone", { type: "tel", maxLength: 20 })}
            {field("complaint_email", "Complaint email", { type: "email", maxLength: 100 })}
          </fieldset>
          <div className="space-y-2 rounded-2xl bg-sage-100 p-4">
            <Ready title="For eSewa or Khalti" missing={missingForPayments(form)} />
            <Ready title="For your website" missing={missingForSite(form)} />
            <p className="text-xs text-slate-600">They also ask for papers: registration certificate, PAN or VAT certificate, tax clearance and the owner's ID. Send those to them directly. NIRMAAN does not keep copies.</p>
          </div>
          {tick("show_on_site", "Show the registration, PAN, address and complaint contact at the bottom of my website")}
          {note && <p role={bad ? "alert" : "status"} className={"text-sm " + (bad ? "text-red-600" : "text-green-700")}>{note}</p>}
          <button disabled={busy} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">{busy ? "Saving..." : "Save details"}</button>
        </form>
      )}
    </div>
  );
}
