import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { showCode } from "../../lib/guardian.js";
import { formatBoth } from "../../lib/bsDate.js";

// Owner/admin, on a current student's form: make a one-time code for a parent or guardian,
// see who is connected, and disconnect someone. The code is shown once and never stored readable.
export default function GuardianAccess({ person }) {
  const [guardians, setGuardians] = useState(/** @type {any[] | null} */ (null));
  const [waitingUntil, setWaitingUntil] = useState(/** @type {string | null} */ (null));
  const [code, setCode] = useState(/** @type {{ code: string, expires_at: string } | null} */ (null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const [list, open] = await Promise.all([
      supabase.rpc("list_guardians", { p_person_id: person.id }),
      supabase.rpc("open_guardian_code", { p_person_id: person.id }),
    ]);
    if (list.error) return setError("Could not load guardians: " + list.error.message);
    setGuardians(list.data ?? []);
    setWaitingUntil(open.data ?? null);
  }, [person.id]);
  useEffect(() => {
    load();
  }, [load]);

  async function makeCode() {
    setBusy(true);
    setError("");
    const { data, error: e } = await supabase.rpc("create_guardian_code", { p_person_id: person.id });
    setBusy(false);
    if (e) return setError(e.message);
    setCode(data?.[0] ?? null);
    setCopied(false);
    load();
  }

  async function cancelCode() {
    setBusy(true);
    const { error: e } = await supabase.rpc("revoke_guardian_codes", { p_person_id: person.id });
    setBusy(false);
    if (e) return setError(e.message);
    setCode(null);
    load();
  }

  async function disconnect(g) {
    if (!window.confirm("Disconnect " + (g.full_name || g.email) + "? They will no longer see " + person.full_name + "'s attendance and marks.")) return;
    const { error: e } = await supabase.from("guardian_links").delete().eq("id", g.link_id);
    if (e) return setError(e.message);
    load();
  }

  const message = code
    ? "To see " + person.full_name + "'s attendance, marks and school notices on NIRMAAN: open " + window.location.origin +
      "/family , log in or create a free account, then enter this code: " + showCode(code.code) + " (works once, until " + code.expires_at.slice(0, 10) + ")."
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setError("Could not copy here. Write the code down instead.");
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-sage-200 bg-sage-50/60 p-4 sm:col-span-2" aria-label="Guardian access">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4" /> Guardian access</h3>
        <p className="mt-1 text-xs text-slate-600">
          Parents and guardians can see this student's attendance, marks, school notices and calendar. They cannot see other students or staff-room notices.
        </p>
      </div>

      {guardians === null && !error && <p className="text-xs text-slate-500">Loading...</p>}
      {guardians && guardians.length > 0 && (
        <ul className="space-y-1">
          {guardians.map((g) => (
            <li key={g.link_id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                <b>{g.full_name || "Guardian"}</b>{g.relation ? " (" + g.relation + ")" : ""} <span className="text-slate-500">· {g.email}</span>
              </span>
              <button type="button" onClick={() => disconnect(g)} aria-label={"Disconnect " + (g.full_name || g.email)} className="rounded-full p-1.5 text-red-600 hover:bg-red-50">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {guardians && guardians.length === 0 && <p className="text-xs text-slate-500">No guardian connected yet.</p>}

      {code ? (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-white p-3">
          <p className="text-xs text-slate-600">Give this code to the parent or guardian. It is shown only now, works once, and stops working on {formatBoth(code.expires_at.slice(0, 10))}.</p>
          <p className="font-mono text-2xl font-bold tracking-widest">{showCode(code.code)}</p>
          <p className="text-xs text-slate-600">They open <b>{window.location.host}/family</b>, log in or create an account, and enter the code.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-full border border-sage-300 px-3 py-1.5 text-xs font-semibold hover:bg-sage-100">
              <Copy className="h-3.5 w-3.5" /> {copied ? "Copied message" : "Copy message to send"}
            </button>
            <button type="button" disabled={busy} onClick={cancelCode} className="rounded-full px-3 py-1.5 text-xs text-red-600 hover:bg-red-50">Cancel this code</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy || guardians === null} onClick={makeCode}
            className="rounded-full bg-forest-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
            {busy ? "Making..." : waitingUntil ? "Make a new code" : "Make a code for a guardian"}
          </button>
          {waitingUntil && (
            <>
              <span className="text-xs text-slate-600">A code is waiting to be used. A new one replaces it.</span>
              <button type="button" disabled={busy} onClick={cancelCode} className="text-xs text-red-600 hover:underline">Cancel it</button>
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </section>
  );
}
