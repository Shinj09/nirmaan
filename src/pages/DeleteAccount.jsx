import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { authMessage } from "../lib/authMessage.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { phraseFor, phraseMatches, warnings, whatGoes } from "../lib/deleteAccount.js";

const input = "w-full rounded-xl border border-sage-300 bg-cream px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";

// One page for everyone: owners, team members, parents and people who only signed up.
export default function DeleteAccount() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(/** @type {any} */ (null));
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (done) return;
    supabase.rpc("account_summary").then(({ data, error: e }) => {
      if (e) setError("Could not load your account. Please try again later.");
      else setSummary(data);
    });
  }, [done]);

  async function remove(e) {
    e.preventDefault();
    setError("");
    if (!phraseMatches(typed, phraseFor(summary))) return setError(`Type ${phraseFor(summary)} to confirm.`);
    setBusy(true);
    const check = await supabase.auth.signInWithPassword({ email: user.email, password });
    if (check.error) {
      setBusy(false);
      return setError(check.error.code === "invalid_credentials" ? "Wrong password. Nothing was deleted." : authMessage(check.error));
    }
    const { data, error: failed } = await supabase.functions.invoke("delete-account", { body: { confirm: "delete-my-account" } });
    if (failed || !data?.deleted) {
      setBusy(false);
      const said = await failed?.context?.json?.().catch(() => null);
      return setError(said?.error ?? "Could not delete your account. Please try again in a few minutes.");
    }
    setDone(true);
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login?deleted=1", { replace: true });
  }

  const warn = summary ? warnings(summary) : [];
  return (
    <div className="min-h-screen bg-cream px-4 py-10">
      <main className="mx-auto max-w-lg rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Delete your account</h1>
        <p className="mt-1 break-words text-sm text-slate-600">Logged in as {user?.email}</p>
        {!summary && !error && <p className="mt-6 text-sm text-slate-500">Loading...</p>}
        {summary && (
          <form onSubmit={remove} className="mt-5 space-y-5">
            <div className="text-sm">
              <p className="font-semibold">This is deleted for good. It cannot be undone:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">{whatGoes(summary).map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            {warn.length > 0 && (
              <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                <ul className="space-y-1">{warn.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            )}
            {(summary.teams.length > 0 || summary.children > 0) && (
              <p className="text-sm text-slate-600">
                Records that a school or business keeps itself stay with them, for example attendance, marks, fee receipts and its own staff list. Ask them if you want those removed.
              </p>
            )}
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Type <b>{phraseFor(summary)}</b> to confirm</span>
              <input className={input} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" required />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Your password</span>
              <input className={input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            <button disabled={busy} className="min-h-11 w-full rounded-xl bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
              {busy ? "Deleting..." : "Delete my account for good"}
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        <p className="mt-6 text-center text-sm"><Link to="/dashboard" className="underline">Keep my account</Link></p>
      </main>
    </div>
  );
}
