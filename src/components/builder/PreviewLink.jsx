import { useState } from "react";
import { Copy, ExternalLink, Link2 } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { previewUrl, studioError } from "../../lib/websiteStudio.js";

/**
 * A private link that shows the saved draft to anyone who has it (a principal, a partner), without publishing it.
 * @param {{ businessId: string, token: string | null, onChange: (token: string | null) => void }} props
 */
export default function PreviewLink({ businessId, token, onChange }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const url = previewUrl(window.location.origin, token);

  async function change(on) {
    if (on && token && !window.confirm("Make a new preview link? The old link stops working.")) return;
    if (!on && !window.confirm("Switch the preview link off? Nobody can open it after this.")) return;
    setBusy(true);
    setNote("");
    const { data, error } = await supabase.rpc("set_preview_link", { p_business_id: businessId, p_on: on });
    setBusy(false);
    if (error) return setNote(studioError(error, "Could not change the preview link. Please try again."));
    onChange(typeof data === "string" ? data : null);
    setNote(on ? "Link ready. Anyone who has it can see your saved draft." : "The preview link is switched off.");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied.");
    } catch {
      setNote("Could not copy. Select the link and copy it yourself.");
    }
  }

  const small = "inline-flex min-h-10 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-50";
  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <Link2 className="h-4 w-4" aria-hidden="true" /> Preview link
      </h3>
      <p className="text-xs text-slate-500">
        Show your saved draft to someone before it goes live. Anyone who has the link can see it, so share it only with people you trust.
      </p>
      {token ? (
        <>
          <input readOnly value={url} aria-label="Preview link" onFocus={(e) => e.target.select()} className="w-full truncate rounded-md border bg-slate-50 px-3 py-2 text-xs" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={small}>
              <Copy className="h-4 w-4" aria-hidden="true" /> Copy link
            </button>
            <a href={url} target="_blank" rel="noreferrer" className={small}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open
            </a>
            <button type="button" disabled={busy} onClick={() => change(true)} className={small}>New link</button>
            <button type="button" disabled={busy} onClick={() => change(false)} className={small + " text-red-700"}>Switch off</button>
          </div>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={() => change(true)} className={small}>
          {busy ? "Making a link..." : "Make a preview link"}
        </button>
      )}
      {note && <p role="status" className="text-xs text-slate-600">{note}</p>}
    </div>
  );
}
