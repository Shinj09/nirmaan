import ImageField from "./ImageField.jsx";
import LinkPicker from "./LinkPicker.jsx";
import IndustryFields, { INDUSTRY_SECTION_TYPES } from "./IndustryFields.jsx";
import ShopFields, { SHOP_SECTION_TYPES } from "./ShopFields.jsx";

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

function HeadingField({ s, set }) {
  return (
    <Field label="Heading">
      <input className={inputCls} maxLength={120} value={s.heading} onChange={(e) => set("heading", e.target.value)} />
    </Field>
  );
}

export default function SectionFields({ s, i, setSection, businessId, hasEnquiry = false, hasProducts = false }) {
  const set = (field, value) => setSection(i, field, value);

  if (INDUSTRY_SECTION_TYPES.includes(s.type)) {
    return <IndustryFields s={s} set={set} businessId={businessId} hasEnquiry={hasEnquiry} hasProducts={hasProducts} />;
  }
  if (SHOP_SECTION_TYPES.includes(s.type)) {
    return <ShopFields s={s} set={set} businessId={businessId} hasEnquiry={hasEnquiry} hasProducts={hasProducts} />;
  }

  if (s.type === "hero") {
    return (
      <>
        <HeadingField s={s} set={set} />
        <Field label="Sub heading">
          <textarea className={inputCls} rows={2} maxLength={300} value={s.subheading} onChange={(e) => set("subheading", e.target.value)} />
        </Field>
        <Field label="Button text (leave empty for no button)">
          <input className={inputCls} maxLength={40} value={s.buttonText} onChange={(e) => set("buttonText", e.target.value)} />
        </Field>
        {s.buttonText && <LinkPicker value={s.buttonLink} onChange={(v) => set("buttonLink", v)} hasEnquiry={hasEnquiry} hasProducts={hasProducts} />}
        <ImageField
          label="Background photo (optional)"
          businessId={businessId}
          value={s.imageUrl || ""}
          onChange={(url) => set("imageUrl", url)}
          maxSize={1600}
        />
      </>
    );
  }

  if (s.type === "about") {
    return (
      <>
        <HeadingField s={s} set={set} />
        <Field label="Text">
          <textarea className={inputCls} rows={5} maxLength={2000} value={s.body} onChange={(e) => set("body", e.target.value)} />
        </Field>
        <ImageField
          label="Photo beside the text (optional)"
          businessId={businessId}
          value={s.imageUrl || ""}
          onChange={(url) => set("imageUrl", url)}
          maxSize={1400}
        />
      </>
    );
  }

  if (s.type === "contact") {
    return (
      <>
        <HeadingField s={s} set={set} />
        <Field label="Note (for example opening hours)">
          <textarea className={inputCls} rows={2} maxLength={300} value={s.note} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </>
    );
  }

  if (s.type === "itemList") {
    return <HeadingField s={s} set={set} />;
  }

  if (s.type === "highlights") {
    const items = s.items || [];
    const updateItem = (n, field, value) =>
      set("items", items.map((it, idx) => (idx === n ? { ...it, [field]: value } : it)));
    return (
      <>
        <HeadingField s={s} set={set} />
        {items.map((it, n) => (
          <div key={n} className="border rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Highlight {n + 1}</span>
              <button
                type="button"
                onClick={() => set("items", items.filter((_, idx) => idx !== n))}
                className="underline text-red-600"
              >
                Remove
              </button>
            </div>
            <input
              className={inputCls}
              maxLength={60}
              placeholder="Short title"
              value={it.title}
              onChange={(e) => updateItem(n, "title", e.target.value)}
            />
            <textarea
              className={inputCls}
              rows={2}
              maxLength={200}
              placeholder="One or two sentences"
              value={it.text}
              onChange={(e) => updateItem(n, "text", e.target.value)}
            />
          </div>
        ))}
        {items.length < 6 && (
          <button
            type="button"
            onClick={() => set("items", [...items, { title: "New highlight", text: "" }])}
            className="border rounded-md px-3 py-1 text-sm"
          >
            + Add highlight
          </button>
        )}
      </>
    );
  }

  if (s.type === "gallery") {
    const images = s.images || [];
    const updateImage = (n, field, value) =>
      set("images", images.map((im, idx) => (idx === n ? { ...im, [field]: value } : im)));
    return (
      <>
        <HeadingField s={s} set={set} />
        <div className="grid grid-cols-2 gap-3">
          {images.map((im, n) => (
            <div key={im.url + n} className="border rounded-md p-2 space-y-2">
              <img src={im.url} alt="" className="w-full h-24 object-cover rounded" />
              <input
                className={inputCls}
                maxLength={100}
                placeholder="Caption (optional)"
                value={im.caption}
                onChange={(e) => updateImage(n, "caption", e.target.value)}
              />
              <button
                type="button"
                onClick={() => set("images", images.filter((_, idx) => idx !== n))}
                className="text-xs underline text-red-600"
              >
                Remove photo
              </button>
            </div>
          ))}
        </div>
        {images.length < 12 ? (
          <ImageField
            label={images.length === 0 ? "Add your first photo" : "Add another photo"}
            businessId={businessId}
            value=""
            onChange={(url) => url && set("images", [...images, { url, caption: "" }])}
            maxSize={1200}
          />
        ) : (
          <p className="text-xs text-slate-500">You can add up to 12 photos.</p>
        )}
      </>
    );
  }

  if (s.type === "hours") {
    const rows = s.rows || [];
    const updateRow = (n, field, value) =>
      set("rows", rows.map((r, idx) => (idx === n ? { ...r, [field]: value } : r)));
    return (
      <>
        <HeadingField s={s} set={set} />
        {rows.map((r, n) => (
          <div key={n} className="flex items-center gap-2">
            <input
              className={inputCls}
              maxLength={30}
              placeholder="Day"
              value={r.day}
              onChange={(e) => updateRow(n, "day", e.target.value)}
            />
            <input
              className={inputCls}
              maxLength={40}
              placeholder="9:00 AM - 8:00 PM"
              value={r.time}
              onChange={(e) => updateRow(n, "time", e.target.value)}
            />
            <button
              type="button"
              onClick={() => set("rows", rows.filter((_, idx) => idx !== n))}
              className="text-sm underline text-red-600"
            >
              Remove
            </button>
          </div>
        ))}
        {rows.length < 7 && (
          <button
            type="button"
            onClick={() => set("rows", [...rows, { day: "Monday", time: "Enter time" }])}
            className="border rounded-md px-3 py-1 text-sm"
          >
            + Add a day
          </button>
        )}
      </>
    );
  }

  return null;
}