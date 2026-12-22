import ImageField from "./ImageField.jsx";
import LinkPicker from "./LinkPicker.jsx";

// Editor fields for the shop sections (item list with search, category tiles, offer banner).
// Their items come from the products page, so only their own words are edited here. Limits match schema.js.

export const SHOP_SECTION_TYPES = ["productGrid", "categoryTiles", "promoBanner"];

const inputCls = "w-full border rounded-md px-3 py-2 text-sm";

function Field({ label, hint = "", children }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function Switch({ label, checked, onChange }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** @param {{ s: any, set: (field: string, value: any) => void, businessId: string, hasEnquiry?: boolean, hasProducts?: boolean }} props */
export default function ShopFields({ s, set, businessId, hasEnquiry = false, hasProducts = false }) {
  const heading = (
    <Field label="Heading">
      <input className={inputCls} maxLength={120} value={s.heading} onChange={(e) => set("heading", e.target.value)} />
    </Field>
  );

  if (s.type === "productGrid") {
    return (
      <>
        {heading}
        <Field label="Intro (optional)">
          <textarea className={inputCls} rows={2} maxLength={300} value={s.intro} onChange={(e) => set("intro", e.target.value)} />
        </Field>
        <Switch label="Show a search box" checked={s.search} onChange={(v) => set("search", v)} />
        <Switch label="Show category buttons (when you have 2 or more categories)" checked={s.filters} onChange={(v) => set("filters", v)} />
        <p className="text-xs text-slate-500">
          The items come from your Menu page. Sold-out items stay visible, greyed out, and cannot be ordered.
        </p>
      </>
    );
  }

  if (s.type === "categoryTiles") {
    return (
      <>
        {heading}
        <p className="text-xs text-slate-500">
          One tile for each category on your Menu page, with the first photo in it. Items without a category are not shown here.
        </p>
      </>
    );
  }

  return (
    <>
      {heading}
      <Field label="Text (optional)">
        <textarea className={inputCls} rows={2} maxLength={240} value={s.text} onChange={(e) => set("text", e.target.value)} />
      </Field>
      <Field label="Button text (leave empty for no button)">
        <input className={inputCls} maxLength={40} value={s.buttonText} onChange={(e) => set("buttonText", e.target.value)} />
      </Field>
      {s.buttonText && (
        <LinkPicker value={s.buttonLink} onChange={(v) => set("buttonLink", v)} hasEnquiry={hasEnquiry} hasProducts={hasProducts} />
      )}
      <ImageField
        label="Photo (optional)"
        businessId={businessId}
        value={s.imageUrl || ""}
        onChange={(url) => set("imageUrl", url)}
        maxSize={1600}
      />
    </>
  );
}
