import ImageField from "./ImageField.jsx";
import { ENQUIRY_TEXT } from "../../templates/industries.js";

// Editor fields for the Industry-pack sections. One list editor serves every repeating section,
// with the same length limits as schema.js so the owner cannot type more than will be saved.

const inputCls = "w-full border rounded-md px-3 py-2 text-sm";

function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function Text({ label, value, onChange, max, rows = 0, placeholder = "" }) {
  return (
    <Field label={label}>
      {rows ? (
        <textarea className={inputCls} rows={rows} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={inputCls} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

// items: the array; fields: [{ key, label, max, rows? }]; blank: a new empty item.
function ListEditor({ items, onChange, fields, blank, max, itemName, renderExtra }) {
  const update = (n, key, value) => onChange(items.map((it, i) => (i === n ? { ...it, [key]: value } : it)));
  const move = (n, d) => {
    const j = n + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[n], next[j]] = [next[j], next[n]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {items.map((it, n) => (
        <div key={n} className="border rounded-md p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{itemName} {n + 1}</span>
            <span className="flex gap-3">
              <button type="button" disabled={n === 0} onClick={() => move(n, -1)} className="underline disabled:opacity-30">Up</button>
              <button type="button" disabled={n === items.length - 1} onClick={() => move(n, 1)} className="underline disabled:opacity-30">Down</button>
              <button type="button" onClick={() => onChange(items.filter((_, i) => i !== n))} className="underline text-red-600">Remove</button>
            </span>
          </div>
          {fields.map((f) => (
            <Text key={f.key} label={f.label} max={f.max} rows={f.rows} value={it[f.key] || ""} onChange={(v) => update(n, f.key, v)} />
          ))}
          {renderExtra?.(it, n, (key, value) => update(n, key, value))}
        </div>
      ))}
      {items.length < max ? (
        <button type="button" onClick={() => onChange([...items, blank])} className="border rounded-md px-3 py-1 text-sm">
          + Add {itemName.toLowerCase()}
        </button>
      ) : (
        <p className="text-xs text-slate-500">You can add up to {max}.</p>
      )}
    </div>
  );
}

const LISTS = {
  services: {
    key: "items", max: 12, itemName: "Service", blank: { title: "New service", description: "", price: "" },
    fields: [
      { key: "title", label: "Name", max: 100 },
      { key: "description", label: "Description", max: 300, rows: 2 },
      { key: "price", label: "Price (optional)", max: 40 },
    ],
  },
  steps: {
    key: "items", max: 6, itemName: "Step", blank: { title: "New step", text: "" },
    fields: [
      { key: "title", label: "Step", max: 80 },
      { key: "text", label: "Details", max: 240, rows: 2 },
    ],
  },
  team: {
    key: "members", max: 24, itemName: "Person", blank: { name: "New person", role: "", bio: "", photoUrl: "" },
    fields: [
      { key: "name", label: "Name", max: 80 },
      { key: "role", label: "Role", max: 80 },
      { key: "bio", label: "Short bio (optional)", max: 240, rows: 2 },
    ],
  },
  testimonials: {
    key: "items", max: 9, itemName: "Review", blank: { quote: "Write the customer's words here.", name: "Customer name", role: "" },
    fields: [
      { key: "quote", label: "What they said", max: 400, rows: 3 },
      { key: "name", label: "Name", max: 80 },
      { key: "role", label: "Who they are (optional)", max: 80 },
    ],
  },
  faq: {
    key: "items", max: 15, itemName: "Question", blank: { question: "New question?", answer: "Write the answer." },
    fields: [
      { key: "question", label: "Question", max: 160 },
      { key: "answer", label: "Answer", max: 800, rows: 3 },
    ],
  },
  stats: {
    key: "items", max: 4, itemName: "Number", blank: { value: "100+", label: "Describe the number" },
    fields: [
      { key: "value", label: "Number", max: 20 },
      { key: "label", label: "What it counts", max: 60 },
    ],
  },
  notices: {
    key: "items", max: 10, itemName: "Notice", blank: { date: "", title: "New notice", text: "" },
    fields: [
      { key: "date", label: "Date (optional)", max: 30 },
      { key: "title", label: "Title", max: 120 },
      { key: "text", label: "Details", max: 400, rows: 2 },
    ],
  },
};

export const INDUSTRY_SECTION_TYPES = [...Object.keys(LISTS), "cta", "enquiry"];

export default function IndustryFields({ s, set, businessId }) {
  const heading =
    s.type === "stats" ? (
      <Text label="Heading (optional)" max={120} value={s.heading} onChange={(v) => set("heading", v)} />
    ) : (
      <Text label="Heading" max={120} value={s.heading} onChange={(v) => set("heading", v)} />
    );

  if (s.type === "cta") {
    return (
      <>
        {heading}
        <Text label="Text" max={240} rows={2} value={s.text} onChange={(v) => set("text", v)} />
        <Text label="Button text" max={40} value={s.buttonText} onChange={(v) => set("buttonText", v)} />
        <Field label="Button link" hint="#enquire jumps to your form, #contact to contact, or use https://, tel: or mailto:.">
          <input className={inputCls} value={s.buttonLink} onChange={(e) => set("buttonLink", e.target.value)} />
        </Field>
      </>
    );
  }

  if (s.type === "enquiry") {
    return (
      <>
        {heading}
        <Text label="Note above the form" max={300} rows={2} value={s.note} onChange={(v) => set("note", v)} />
        <Field label="What is the form for?">
          <select className={inputCls} value={s.kind} onChange={(e) => set("kind", e.target.value)}>
            <option value="enquiry">General enquiries</option>
            <option value="admission">Admissions (schools, colleges, classes)</option>
            <option value="consultation">Consultations and appointments</option>
          </select>
        </Field>
        <Field
          label={'Choices for "' + (ENQUIRY_TEXT[s.kind] || ENQUIRY_TEXT.enquiry).subject + '"'}
          hint="Separate with commas, for example: Grade 1, Grade 2, +2 Science. Leave empty for a free text box."
        >
          {/* Saved when the box loses focus; the key resets the box if the choices change elsewhere. */}
          <input
            key={s.subjectOptions.join("|")}
            className={inputCls}
            defaultValue={s.subjectOptions.join(", ")}
            onBlur={(e) =>
              set(
                "subjectOptions",
                e.target.value.split(",").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 12)
              )
            }
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.askPreferredTime} onChange={(e) => set("askPreferredTime", e.target.checked)} />
          Ask for the best time to call
        </label>
        <p className="text-xs text-slate-500">Messages arrive in Enquiries in your dashboard.</p>
      </>
    );
  }

  const list = LISTS[s.type];
  if (!list) return null;
  return (
    <>
      {heading}
      {s.type === "services" && <Text label="Intro (optional)" max={300} rows={2} value={s.intro} onChange={(v) => set("intro", v)} />}
      <ListEditor
        items={s[list.key] || []}
        onChange={(v) => set(list.key, v)}
        fields={list.fields}
        blank={list.blank}
        max={list.max}
        itemName={list.itemName}
        renderExtra={
          s.type === "team"
            ? (it, n, update) => (
                <ImageField label="Photo (optional)" businessId={businessId} value={it.photoUrl || ""} onChange={(url) => update("photoUrl", url)} maxSize={600} />
              )
            : undefined
        }
      />
    </>
  );
}
