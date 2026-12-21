import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Link2, Trash2, UserPlus, Users } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { ROLE_TEXT, inviteLink, prettyCode } from "../../lib/team.js";

const input = "w-full rounded-xl border border-sage-300 bg-cream px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          window.prompt("Copy this:", text);
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-sage-300 px-3 py-1.5 text-xs font-semibold hover:bg-sage-100"
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {done ? "Copied" : label}
    </button>
  );
}

// Who works here, what each person can do, and invites by link or code (no email needed).
export default function TeamCard({ business, role, onLeft }) {
  const [team, setTeam] = useState([]);
  const [invites, setInvites] = useState([]);
  const [form, setForm] = useState({ role: "staff", label: "" });
  const [fresh, setFresh] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const isOwner = role === "owner";
  const canInvite = role === "owner" || role === "admin";

  const load = useCallback(async () => {
    const t = await supabase.rpc("list_team", { p_business_id: business.id });
    setTeam(t.data ?? []);
    if (canInvite) {
      const i = await supabase
        .from("business_invites")
        .select("id, code, role, label, expires_at")
        .eq("business_id", business.id)
        .is("used_at", null)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false });
      setInvites(i.data ?? []);
    }
  }, [business.id, canInvite]);

  useEffect(() => {
    load();
  }, [load]);

  async function invite(e) {
    e.preventDefault();
    setBusy(true);
    setNote("");
    const { data, error } = await supabase.rpc("create_invite", { p_business_id: business.id, p_role: form.role, p_label: form.label });
    setBusy(false);
    if (error) return setNote("Error: " + error.message);
    setFresh(data?.[0] ?? null);
    setForm({ role: "staff", label: "" });
    load();
  }

  async function act(fn, args, done) {
    setNote("");
    const { error } = await supabase.rpc(fn, args);
    if (error) return setNote("Error: " + error.message);
    if (done) setNote(done);
    load();
  }

  function remove(person) {
    const leaving = person.is_me;
    const text = leaving ? "Leave " + business.name + "? You will lose access." : "Remove " + (person.full_name || person.email || "this person") + " from the team?";
    if (!window.confirm(text)) return;
    act("remove_member", { p_business_id: business.id, p_user_id: person.user_id }, leaving ? "" : "Removed.").then(() => {
      if (leaving) onLeft?.();
    });
  }

  return (
    <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
      <h2 className="flex items-center gap-2 font-semibold"><Users className="h-5 w-5" /> Team</h2>
      <p className="mt-1 text-sm text-slate-600">Everyone who can log in to {business.name}.</p>

      <ul className="mt-4 divide-y divide-sage-200">
        {team.map((p) => (
          <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {p.full_name || p.email || "Team member"} {p.is_me && <span className="text-slate-500">(you)</span>}
              </p>
              {p.email && p.full_name && <p className="truncate text-xs text-slate-500">{p.email}</p>}
            </div>
            <div className="flex items-center gap-2">
              {isOwner && p.role !== "owner" ? (
                <select
                  aria-label={"Role of " + (p.full_name || p.email)}
                  value={p.role}
                  onChange={(e) => act("set_member_role", { p_business_id: business.id, p_user_id: p.user_id, p_role: e.target.value }, "Role changed.")}
                  className="rounded-lg border border-sage-300 bg-cream px-2 py-1.5 text-xs"
                >
                  <option value="admin">Admin</option>
                  <option value="staff">Staff</option>
                </select>
              ) : (
                <span className="rounded-full bg-sage-100 px-2.5 py-1 text-xs font-semibold">{ROLE_TEXT[p.role]?.name ?? p.role}</span>
              )}
              {p.role !== "owner" && (p.is_me || isOwner || (role === "admin" && p.role === "staff")) && (
                <button type="button" onClick={() => remove(p)} aria-label={p.is_me ? "Leave this business" : "Remove " + (p.full_name || p.email)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {canInvite && (
        <form onSubmit={invite} className="mt-5 space-y-3 border-t border-sage-200 pt-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><UserPlus className="h-4 w-4" /> Invite someone</h3>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <input className={input} maxLength={80} placeholder="Who is it for? (optional, e.g. Ram, cashier)" value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} />
            <select className={input} value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} aria-label="Role">
              <option value="staff">Staff</option>
              {isOwner && <option value="admin">Admin</option>}
            </select>
          </div>
          <p className="text-xs text-slate-500">{ROLE_TEXT[form.role].can}</p>
          <button disabled={busy} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">
            {busy ? "Making..." : "Make invite link"}
          </button>
        </form>
      )}

      {fresh && (
        <div className="mt-4 rounded-2xl border border-forest-700/20 bg-sage-100 p-4" role="status">
          <p className="text-sm font-semibold">Send this to the person (Viber, WhatsApp, SMS):</p>
          <p className="mt-2 break-all font-mono text-sm">{inviteLink(fresh.code)}</p>
          <p className="mt-1 text-sm">Or they open NIRMAAN and type the code <span className="font-mono font-bold">{prettyCode(fresh.code)}</span></p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={inviteLink(fresh.code)} label="Copy link" />
            <CopyButton text={fresh.code} label="Copy code" />
          </div>
          <p className="mt-2 text-xs text-slate-600">Works once, for 7 days. Anyone with the link can join, so send it only to this person.</p>
        </div>
      )}

      {canInvite && invites.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Open invites</h3>
          <ul className="mt-2 space-y-2">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-200 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <Link2 className="mr-1 inline h-3.5 w-3.5" />
                  <span className="font-mono">{prettyCode(i.code)}</span> · {ROLE_TEXT[i.role].name}
                  {i.label && <> · {i.label}</>}
                  <span className="text-xs text-slate-500"> · until {new Date(i.expires_at).toLocaleDateString()}</span>
                </span>
                <span className="flex gap-2">
                  <CopyButton text={inviteLink(i.code)} label="Copy link" />
                  <button type="button" onClick={() => act("revoke_invite", { p_id: i.id }, "Invite cancelled.")} className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                    Cancel
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {note && <p role="status" className={"mt-3 text-sm " + (note.startsWith("Error") ? "text-red-600" : "text-green-700")}>{note}</p>}
    </div>
  );
}
