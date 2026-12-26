import { useContext, useEffect, useId, useRef, useState } from "react";
import { COUNTRIES, LINK_KINDS, buildLink, numberProblem, parseLink } from "../../lib/links.js";
import { SitePagesContext } from "./SitePagesContext.js";

const inputCls = "w-full min-h-11 border rounded-md px-3 py-2 text-sm";

const PLACEHOLDER = {
  facebook: "Page name, or paste the page link",
  instagram: "@yourname, or paste the profile link",
  tiktok: "@yourname, or paste the profile link",
  email: "you@example.com",
  web: "https://example.com",
};

/**
 * Picks what a website button does. The owner chooses WhatsApp, a phone call, a social page and so on,
 * then types only the part they know (a phone number, a page name). Saves a ready link through onChange.
 * @param {{label?: string, value: string, onChange: (link: string) => void, hasEnquiry?: boolean, hasProducts?: boolean}} props
 */
export default function LinkPicker({ label = "When someone taps the button", value, onChange, hasEnquiry = false, hasProducts = false }) {
  const id = useId();
  const pages = useContext(SitePagesContext);
  const [f, setF] = useState(() => parseLink(value));
  const last = useRef(value);

  // A change from outside (AI builder, undo of a whole section) re-reads the link.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setF(parseLink(value));
    }
  }, [value]);

  function update(patch) {
    const next = { ...f, ...patch };
    setF(next);
    const link = buildLink(next);
    last.current = link;
    onChange(link);
  }

  // Jumps are offered only to parts the page has (or a link that is already saved).
  const kinds = LINK_KINDS.filter(
    (k) => (k.id !== "enquire" || hasEnquiry || f.kind === "enquire") && (k.id !== "products" || hasProducts || f.kind === "products") &&
      (k.id !== "page" || pages.length > 1 || f.kind === "page")
  );
  const phone = f.kind === "whatsapp" || f.kind === "call";
  const problem = phone && f.number !== "" ? numberProblem(f.number) : "";
  const country = COUNTRIES.find((c) => c.code === f.country);

  return (
    <div className="space-y-2">
      <label htmlFor={id + "-kind"} className="block text-sm font-medium">{label}</label>
      <select id={id + "-kind"} className={inputCls} value={f.kind} onChange={(e) => update({ kind: e.target.value, ...(e.target.value === "page" || f.kind === "page" ? { value: "" } : {}) })}>
        {kinds.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
      </select>

      {f.kind === "page" && (
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-600">Page</span>
          <select className={inputCls} value={pages.some((p) => p.slug === f.value) ? f.value : ""} onChange={(e) => update({ value: e.target.value })}>
            {pages.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
          </select>
        </label>
      )}

      {phone && (
        <div className="grid grid-cols-[minmax(0,11rem)_1fr] gap-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">Country</span>
            <select className={inputCls} value={f.country} onChange={(e) => update({ country: e.target.value })}>
              {!country && <option value={f.country}>+{f.country}</option>}
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name} (+{c.code})</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">{f.kind === "whatsapp" ? "WhatsApp number" : "Phone number"}</span>
            <span className="flex items-center rounded-md border focus-within:ring-2 focus-within:ring-forest-700/30">
              <span className="pl-3 text-sm text-slate-500" aria-hidden="true">+{f.country}</span>
              <input
                className="min-h-11 w-full rounded-md bg-transparent px-2 py-2 text-sm outline-none"
                type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={20}
                placeholder={f.country === "977" ? "98XXXXXXXX" : "Number"}
                aria-invalid={problem ? true : undefined}
                value={f.number}
                onChange={(e) => update({ number: e.target.value })}
              />
            </span>
          </label>
          {problem && <p className="col-span-2 text-xs text-red-600" role="alert">{problem}</p>}
        </div>
      )}

      {PLACEHOLDER[f.kind] && (
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-600">
            {f.kind === "email" ? "Email address" : f.kind === "web" ? "Web address" : "Page or profile"}
          </span>
          <input
            className={inputCls}
            type={f.kind === "email" ? "email" : "text"}
            maxLength={300}
            placeholder={PLACEHOLDER[f.kind]}
            value={f.value}
            onChange={(e) => update({ value: e.target.value })}
          />
        </label>
      )}

      {buildLink(f) && f.kind !== "page" && f.kind !== "contact" && f.kind !== "enquire" && f.kind !== "products" && (
        <p className="break-all text-xs text-slate-500">Opens: {buildLink(f)}</p>
      )}
    </div>
  );
}
