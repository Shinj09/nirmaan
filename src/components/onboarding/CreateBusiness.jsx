import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Sparkles } from "lucide-react";
import { Card, Field, fieldClass } from "../ui/Card.jsx";
import Switch from "../ui/Switch.jsx";
import { supabase } from "../../lib/supabase.js";
import { setModule } from "../../lib/modules.js";
import { cleanCode } from "../../lib/team.js";
import { FOCUS_TYPES } from "../../templates/industries.js";
import { MODULE_TEXT, moduleChoices } from "../../platform/moduleText.js";
import { hasModule } from "../../platform/registry.js";
import { suggestType, withoutContacts } from "../../platform/suggestType.js";

function makeSlug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "business";
  return base + "-" + Math.random().toString(36).slice(2, 6);
}

const primary = "min-h-11 w-full rounded-xl bg-amber-500 px-6 py-3 font-semibold text-forest-950 hover:bg-amber-400 disabled:opacity-50";
const offered = (/** @type {unknown} */ type) => FOCUS_TYPES.some((t) => t.value === type);

/** Asks the AI only when the words are not clear. @returns {Promise<string>} a type, "none" for a kind not ready yet, or "" */
async function askAi(/** @type {string} */ text) {
  const { data, error } = await supabase.functions.invoke("ask-nirmaan", { body: { suggest: withoutContacts(text) } });
  if (error) return "";
  return data?.type === "none" || offered(data?.type) ? data.type : "";
}

const NOTE = {
  clear: "This is our suggestion from your description. Change it if it is wrong.",
  unclear: "We could not tell the type from your description. Please choose it.",
  notReady: "NIRMAAN is not made for this kind of business yet. These are the kinds it is ready for today. If none of them fits, please wait: we do not want to promise what does not exist.",
  self: "Choose the type that fits best.",
};

// Two steps: describe the business, then confirm the suggested setup. Nothing is saved before "Create my workspace".
export default function CreateBusiness({ onCreated, userId }) {
  const [form, setForm] = useState({ name: "", business_type: "", description: "", location: "", phone: "" });
  const [note, setNote] = useState(/** @type {keyof typeof NOTE | null} */ (null)); // null: still on the first step
  const [changed, setChanged] = useState(/** @type {Record<string, boolean>} */ ({}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [left, setLeft] = useState(/** @type {string[]} */ ([])); // created, but these could not be switched
  const update = (/** @type {string} */ field, /** @type {string} */ value) => setForm((f) => ({ ...f, [field]: value }));

  function propose(/** @type {keyof typeof NOTE} */ why, type = "") {
    setChanged({});
    update("business_type", type);
    setNote(why);
  }

  async function suggest(e) {
    e.preventDefault();
    const text = form.name + ". " + form.description;
    const words = suggestType(text);
    if (words.kind === "clear") return propose("clear", words.type);
    if (words.kind === "notReady") return propose("notReady");
    setBusy(true);
    const type = await askAi(text).catch(() => "");
    setBusy(false);
    propose(type === "none" ? "notReady" : type ? "clear" : "unclear", type === "none" ? "" : type);
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase
      .from("businesses")
      .insert({ ...form, owner_id: userId, slug: makeSlug(form.name) })
      .select()
      .single();
    if (err) {
      setBusy(false);
      return setError("Your workspace could not be created. Please try again.");
    }
    const failed = [];
    for (const { id, on } of moduleChoices(draft).switchable) {
      if (on !== hasModule({ business_type: form.business_type }, id) && (await setModule(data.id, id, on))) failed.push(MODULE_TEXT[id].name);
    }
    setBusy(false);
    if (failed.length) return setLeft(failed);
    onCreated();
  }

  const draft = { business_type: form.business_type, modules: changed };
  const { fixed, switchable } = moduleChoices(draft);

  if (left.length > 0) {
    return (
      <div className="mx-auto max-w-xl p-6 pt-10">
        <Card>
          <h1 className="text-2xl font-bold">Your workspace is ready</h1>
          <p className="mt-2 text-sm text-slate-600">One thing did not work: {left.join(", ")} could not be switched as you asked. You can do that in Settings.</p>
          <button type="button" onClick={onCreated} className={primary + " mt-5"}>Open my workspace</button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 p-6 pt-10">
      {note === null && (
        <Link to="/family" className="block rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm hover:bg-amber-100">
          <b>Parent or guardian?</b> If your child's school gave you a code, enter it here to see their attendance and marks.
        </Link>
      )}
      <Card>
        <p className="text-xs font-semibold text-slate-500">Step {note === null ? 1 : 2} of 2</p>
        {note === null ? (
          <form onSubmit={suggest} className="mt-1 space-y-4">
            <div>
              <h1 className="text-2xl font-bold">Welcome to NIRMAAN</h1>
              <p className="mt-1 text-sm text-slate-600">Tell us about your business, and we suggest a setup. You can change everything later.</p>
            </div>
            <Field label="Business name">{(p) => <input {...p} className={fieldClass} maxLength={100} required placeholder="For example Himalayan Momo House" value={form.name} onChange={(e) => update("name", e.target.value)} />}</Field>
            <Field label="What do you do?" hint="English or Nepali. If our own word list does not understand it, the name and this text go to Google's Gemini AI, without phone numbers and email addresses.">
              {(p) => <textarea {...p} className={fieldClass} rows={3} maxLength={1000} placeholder="For example: we sell momo and thukpa in Butwal, and people order for home" value={form.description} onChange={(e) => update("description", e.target.value)} />}
            </Field>
            <button disabled={busy || !form.description.trim()} className={primary}>
              <Sparkles className="mr-2 inline h-4 w-4" aria-hidden="true" />{busy ? "Thinking..." : "Suggest my setup"}
            </button>
            <button type="button" disabled={busy || !form.name.trim()} onClick={() => propose("self")} className="min-h-11 w-full text-sm text-slate-600 underline disabled:opacity-50">I will choose myself</button>
          </form>
        ) : (
          <form onSubmit={create} className="mt-1 space-y-4">
            <h1 className="text-2xl font-bold">{form.business_type ? "Your setup" : "What kind of business is it?"}</h1>
            <p role="status" className="text-sm text-slate-600">{NOTE[note]}</p>
            <Field label="Business type">
              {(p) => (
                <select {...p} className={fieldClass} required value={form.business_type} onChange={(e) => { setChanged({}); update("business_type", e.target.value); }}>
                  <option value="" disabled>Choose...</option>
                  {FOCUS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              )}
            </Field>
            {form.business_type && (
              <>
                <div>
                  <h2 className="text-sm font-semibold">Included</h2>
                  <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
                    {fixed.map((id) => <li key={id} className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-green-700" aria-hidden="true" /> {MODULE_TEXT[id].name}</li>)}
                  </ul>
                </div>
                {switchable.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold">Do you need these?</h2>
                    <div className="mt-1 divide-y divide-sage-200">
                      {switchable.map(({ id, on }) => (
                        <Switch key={id} on={on} label={MODULE_TEXT[id].name} text={on ? MODULE_TEXT[id].text : MODULE_TEXT[id].off} onChange={(next) => setChanged((c) => ({ ...c, [id]: next }))} />
                      ))}
                    </div>
                  </div>
                )}
                <Field label="Location (optional)">{(p) => <input {...p} className={fieldClass} placeholder="For example Butwal, Rupandehi" value={form.location} onChange={(e) => update("location", e.target.value)} />}</Field>
                <Field label="Phone (optional)">{(p) => <input {...p} className={fieldClass} inputMode="tel" placeholder="98XXXXXXXX" value={form.phone} onChange={(e) => update("phone", e.target.value)} />}</Field>
              </>
            )}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button disabled={busy || !form.business_type} className={primary}>{busy ? "Creating..." : "Create my workspace"}</button>
            <button type="button" disabled={busy} onClick={() => setNote(null)} className="min-h-11 w-full text-sm text-slate-600 underline">Back</button>
          </form>
        )}
      </Card>
      {note === null && <JoinWithCode />}
      <p className="text-center text-xs"><Link to="/delete-account" className="text-slate-600 underline">Delete my account</Link></p>
    </div>
  );
}

// For someone who was told a code (by phone or SMS) instead of getting the link.
function JoinWithCode() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const code = cleanCode(text);
        if (!code) return setError("Codes have 10 letters and numbers, like ABCDE-FGHJK.");
        navigate("/join/" + code);
      }}
      className="mt-4 rounded-3xl border border-sage-200 bg-white/70 p-5"
    >
      <p className="text-sm font-semibold">Joining someone else's business?</p>
      <p className="mt-1 text-xs text-slate-600">Type the invite code the owner gave you.</p>
      <div className="mt-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
          placeholder="ABCDE-FGHJK"
          aria-label="Invite code"
          maxLength={14}
          className="min-w-0 flex-1 rounded-xl border border-sage-300 bg-cream px-4 py-2.5 font-mono text-sm uppercase outline-none focus:border-forest-700"
        />
        <button className="rounded-xl border border-sage-300 px-5 py-2.5 text-sm font-semibold hover:bg-sage-100">Join</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  );
}
