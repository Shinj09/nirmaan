import { useEffect, useRef, useState } from "react";
import { Eye, History, RotateCcw, X } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { studioError, versionWhen } from "../../lib/websiteStudio.js";
import { validateSite } from "../../templates/schema.js";
import SiteRenderer from "./SiteRenderer.jsx";

/**
 * The published versions of the website, newest first (the newest 30 are kept), with a look at each and a way back.
 * @param {{ businessId: string, refreshKey: number, products: any[], isPublished: boolean, disabled: boolean, onRestored: (result: any) => void }} props
 */
export default function WebsiteHistory({ businessId, refreshKey, products, isPublished, disabled, onRestored }) {
  const [versions, setVersions] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState(/** @type {null | { version: any, site: any, failed?: boolean }} */ (null));
  const [restoring, setRestoring] = useState("");

  useEffect(() => {
    let live = true;
    supabase
      .from("website_versions")
      .select("id, created_at, published_by_name, restored_from_at")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data, error: err }) => {
        if (!live) return;
        setError(err ? studioError(err, "Could not load the history. Please reload the page.") : "");
        setVersions(err ? [] : data || []);
      });
    return () => {
      live = false;
    };
  }, [businessId, refreshKey]);

  async function view(version) {
    setViewing({ version, site: null });
    const { data, error: err } = await supabase.from("website_versions").select("config").eq("id", version.id).maybeSingle();
    const checked = !err && data ? validateSite(data.config) : null;
    setViewing((v) => (v && v.version.id === version.id ? { version, site: checked?.ok ? checked.data : null, failed: !checked?.ok } : v));
  }

  async function restore(version) {
    const when = versionWhen(version.created_at);
    const ask = isPublished
      ? "Put back the version from " + when + "? Your website shows it right away, and the editor too. Changes you have not published are replaced."
      : "Put back the version from " + when + "? The editor shows it, and your website shows it when you publish again. Changes you have not published are replaced.";
    if (!window.confirm(ask)) return;
    setRestoring(version.id);
    setError("");
    const { data, error: err } = await supabase.rpc("restore_website_version", { p_version_id: version.id });
    setRestoring("");
    if (err) return setError(studioError(err, "Could not restore that version. Please try again."));
    setViewing(null);
    onRestored(data);
  }

  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <History className="h-4 w-4" aria-hidden="true" /> Version history
      </h3>
      <p className="text-xs text-slate-500">Every time you publish, a copy is kept here. The newest 30 are kept.</p>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {versions === null ? (
        <p className="text-xs text-slate-500">Loading...</p>
      ) : versions.length === 0 ? (
        !error && <p className="text-xs text-slate-500">Nothing published yet.</p>
      ) : (
        <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border bg-white">
          {versions.map((v, i) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {versionWhen(v.created_at)}
                  {i === 0 && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Newest</span>}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {v.restored_from_at ? "Restored from " + versionWhen(v.restored_from_at) : "Published"}
                  {v.published_by_name ? " by " + v.published_by_name : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => view(v)} className="inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 text-xs hover:bg-slate-100">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Look
                </button>
                {i > 0 && (
                  <button
                    type="button"
                    disabled={disabled || restoring !== ""}
                    onClick={() => restore(v)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 text-xs hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {restoring === v.id ? "Restoring..." : "Restore"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {disabled && versions && versions.length > 1 && <p className="text-xs text-slate-500">Save your changes before restoring a version.</p>}
      {viewing && (
        <VersionViewer
          viewing={viewing}
          products={products}
          canRestore={!disabled && versions?.[0]?.id !== viewing.version.id}
          restoring={restoring === viewing.version.id}
          onRestore={() => restore(viewing.version)}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

/** A full-screen look at one version. Escape or Close goes back. */
function VersionViewer({ viewing, products, canRestore, restoring, onRestore, onClose }) {
  const closeRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // Once, when it opens: focus Close, and let Escape close it.
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const when = versionWhen(viewing.version.created_at);
  return (
    <div role="dialog" aria-modal="true" aria-label={"Version from " + when} className="fixed inset-0 z-[80] flex flex-col bg-slate-900/70 p-2 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 rounded-t-xl bg-white px-4 py-3">
        <p className="min-w-0 flex-1 text-sm font-semibold">Version from {when}</p>
        {canRestore && (
          <button type="button" disabled={restoring} onClick={onRestore} className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-forest-900 px-3 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> {restoring ? "Restoring..." : "Restore this version"}
          </button>
        )}
        <button ref={closeRef} type="button" onClick={onClose} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm hover:bg-slate-100">
          <X className="h-4 w-4" aria-hidden="true" /> Close
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-b-xl bg-white" style={{ transform: "translateZ(0)" }}>
        {viewing.failed ? (
          <p className="p-6 text-sm text-slate-600">This version could not be shown.</p>
        ) : viewing.site ? (
          <SiteRenderer site={viewing.site} products={products} />
        ) : (
          <p className="p-6 text-sm text-slate-600">Loading...</p>
        )}
      </div>
    </div>
  );
}
