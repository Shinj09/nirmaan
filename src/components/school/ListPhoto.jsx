import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, LoaderCircle, X } from "lucide-react";
import { hasModule } from "../../platform/registry.js";
import { readList } from "../../lib/schoolPhotoApi.js";

const small = "min-h-11 rounded-xl border border-sage-300 bg-white/80 px-4 py-2 text-sm font-semibold hover:bg-white disabled:opacity-50";

/**
 * The "From a photo" button of a school page. The AI reads the photo, and the page shows the lines to check.
 * Off until the owner agrees in Settings, because these photos show the names of children.
 * @param {{ business: any, role: string|null, list: "students"|"staff"|"marks"|"attendance", label: string, wanted?: string,
 *   children: (read: { page: any, done: (text?: string) => void }) => import("react").ReactNode }} props
 */
export default function ListPhoto({ business, role, list, label, wanted = "", children }) {
  const [state, setState] = useState(/** @type {{ busy?: boolean, error?: string, ask?: boolean, page?: any, url?: string, text?: string }} */ ({}));
  const input = useRef(/** @type {HTMLInputElement|null} */ (null));
  const here = useRef(true);
  const url = useRef("");
  const drop = () => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
  };
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      drop();
    };
  }, []);
  const allowed = hasModule(business, "school.photos");

  async function pick(/** @type {import("react").ChangeEvent<HTMLInputElement>} */ e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    drop();
    setState({ busy: true });
    const { page, error } = await readList(business.id, list, file, wanted);
    if (!here.current) return;
    if (error) return setState({ error });
    url.current = URL.createObjectURL(file);
    setState({ page, url: url.current });
  }
  const done = (text = "") => {
    drop();
    setState({ text });
  };

  return (
    <div className="space-y-3">
      {!state.page && (
        <button type="button" disabled={state.busy} aria-busy={state.busy || undefined} className={small + " inline-flex items-center gap-2"}
          onClick={() => (allowed ? input.current?.click() : setState((s) => ({ ask: !s.ask })))}>
          {state.busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
          {state.busy ? "Reading your photo..." : label}
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" aria-label={label} />
      {state.ask && !allowed && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">
          Reading photos of school lists is off, because the photos show children&apos;s names and Google&apos;s AI reads them.{" "}
          {role === "owner" ? <Link to="/settings" className="font-semibold underline">Read more and switch it on in Settings</Link> : "The owner can switch it on in Settings."}
        </p>
      )}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state.text && <p role="status" className="text-sm text-green-700">{state.text}</p>}
      {state.page && (
        <section aria-label="Check what I read" className="glass-card space-y-3 rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">Check what I read</h2>
              <p className="text-sm text-slate-600">
                Nothing is saved yet. I can misread handwriting, so compare every line with your page.
                {state.page.column ? " I copied the column “" + state.page.column + "”." : ""}
              </p>
            </div>
            <button type="button" onClick={() => done()} aria-label="Close without saving" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-sage-100"><X className="h-4 w-4" /></button>
          </div>
          {state.page.more && <p className="rounded-xl bg-amber-50 p-3 text-sm text-slate-900">The page has more lines than I could read at once. Take another photo of the rest.</p>}
          <details>
            <summary className="min-h-8 cursor-pointer text-sm font-semibold text-forest-700">Show the photo</summary>
            <img src={state.url} alt="The page you photographed" className="mt-2 max-h-[70vh] w-full rounded-xl object-contain" />
          </details>
          {children({ page: state.page, done })}
        </section>
      )}
    </div>
  );
}
