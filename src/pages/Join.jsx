import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Users } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { businessAddress } from "../lib/workspace.js";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import { ROLE_TEXT, cleanCode, savePendingInvite } from "../lib/team.js";

const STATUS_TEXT = {
  not_found: "This invite code does not exist. Check it, or ask for a new one.",
  used: "This invite was already used or cancelled. Ask for a new one.",
  expired: "This invite has expired. Ask for a new one.",
};

// /join/ABCDEFGHJK: someone was invited to a team. Logged out: they log in or sign up first
// (the code is kept on this device). Logged in: they see the business and role, then join.
export default function Join() {
  const { code: raw } = useParams();
  const code = cleanCode(raw);
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !code) return;
    if (!user) {
      savePendingInvite(code);
      return;
    }
    supabase.rpc("peek_invite", { p_code: code }).then(({ data, error: e }) => {
      if (e) setError("Could not check the invite: " + e.message);
      else setInfo(data?.[0] ?? { status: "not_found" });
    });
  }, [code, user, loading]);

  async function join() {
    setBusy(true);
    const { data: joined, error: e } = await supabase.rpc("accept_invite", { p_code: code });
    setBusy(false);
    if (e) return setError(e.message);
    // A full reload so the dashboard loads the business they just joined.
    window.location.assign(joined ? businessAddress(joined) : "/dashboard");
  }

  let body;
  if (!code) body = <p className="text-sm text-red-600">{STATUS_TEXT.not_found}</p>;
  else if (loading) body = <p className="text-sm text-slate-600">Loading...</p>;
  else if (!user) {
    body = (
      <div className="space-y-4">
        <p className="text-sm text-slate-700">To join, log in or create a free account. We will bring you back here.</p>
        <div className="flex flex-wrap gap-3">
          <Link to="/register" className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800">Create account</Link>
          <Link to="/login" className="rounded-xl border border-sage-300 px-6 py-2.5 text-sm font-semibold hover:bg-sage-100">Log in</Link>
        </div>
      </div>
    );
  } else if (error) body = <p role="alert" className="text-sm text-red-600">{error}</p>;
  else if (!info) body = <p className="text-sm text-slate-600">Checking the invite...</p>;
  else if (info.status === "member") {
    body = (
      <div className="space-y-4">
        <p className="text-sm text-slate-700">You are already in {info.business_name}.</p>
        <button onClick={() => navigate("/dashboard")} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white">Open dashboard</button>
      </div>
    );
  } else if (info.status !== "open") body = <p role="alert" className="text-sm text-red-600">{STATUS_TEXT[info.status] ?? STATUS_TEXT.not_found}</p>;
  else {
    body = (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-sage-200 bg-white p-4">
          <Users className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">{info.business_name}</p>
            <p className="text-sm text-slate-600">
              As {ROLE_TEXT[info.role]?.name ?? info.role}: {ROLE_TEXT[info.role]?.can}
            </p>
          </div>
        </div>
        <p className="text-xs text-slate-500">Logged in as {user.email}. The owner will see your name and email.</p>
        <button onClick={join} disabled={busy} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">
          {busy ? "Joining..." : "Join " + info.business_name}
        </button>
      </div>
    );
  }

  return (
    <AuthLayout title="Join a team" subtitle="You were invited to help run a business on NIRMAAN.">
      {body}
    </AuthLayout>
  );
}
