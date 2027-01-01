import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { authMessage } from "../../lib/authMessage.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { passwordProblem } from "../../lib/team.js";

const input = "w-full rounded-xl border border-sage-300 bg-cream px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20";

function Note({ text }) {
  if (!text) return null;
  const bad = text.startsWith("Error") || text.startsWith("Wrong");
  return <p role="status" className={"text-sm " + (bad ? "text-red-600" : "text-green-700")}>{text}</p>;
}

// Your own login: the name others in your team see, and your password.
export default function AccountCard() {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [nameNote, setNameNote] = useState("");
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pwNote, setPwNote] = useState("");

  useEffect(() => {
    supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle().then(({ data }) => {
      setName(data?.full_name ?? "");
      setPhone(data?.phone ?? "");
    });
  }, [user.id]);

  async function saveName(e) {
    e.preventDefault();
    if (phone.trim() && !/^[0-9+ -]{7,20}$/.test(phone.trim())) return setNameNote("Error: Enter a valid phone number.");
    const { error } = await supabase.from("profiles").update({ full_name: name.trim().slice(0, 80), phone: phone.trim() }).eq("id", user.id);
    setNameNote(error ? "Error: " + error.message : "Saved.");
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwNote("");
    const problem = passwordProblem(pw.next, pw.again);
    if (problem) return setPwNote("Error: " + problem);
    if (pw.next === pw.current) return setPwNote("Error: The new password must be different.");
    setBusy(true);
    // Check the current password first, so a phone left logged in cannot be used to lock you out.
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: pw.current });
    if (check.error) {
      setBusy(false);
      return setPwNote(check.error.code === "invalid_credentials" ? "Wrong current password." : "Error: " + authMessage(check.error));
    }
    const { error } = await supabase.auth.updateUser({ password: pw.next, current_password: pw.current });
    setBusy(false);
    if (error) return setPwNote("Error: " + authMessage(error));
    setPw({ current: "", next: "", again: "" });
    setPwNote("Password changed. Use the new one next time you log in.");
  }

  const set = (field) => (e) => setPw((p) => ({ ...p, [field]: e.target.value }));
  const type = show ? "text" : "password";

  return (
    <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
      <h2 className="font-semibold">Your account</h2>
      <p className="mt-1 text-sm text-slate-600">Logged in as {user.email}</p>

      <form onSubmit={saveName} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-[14rem] flex-1 text-sm">
          <span className="mb-1 block font-medium">Your name (your team sees this)</span>
          <input className={input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="For example Sita Sharma" />
        </label>
        <label className="min-w-[14rem] flex-1 text-sm">
          <span className="mb-1 block font-medium">Your phone (only you see this)</span>
          <input className={input} type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
        </label>
        <button className="rounded-xl border border-sage-300 px-5 py-2.5 text-sm font-semibold hover:bg-sage-100">Save</button>
      </form>
      <div className="mt-2"><Note text={nameNote} /></div>

      <form onSubmit={changePassword} className="mt-6 space-y-3 border-t border-sage-200 pt-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4" /> Change password</h3>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Current password</span>
          <input className={input} type={type} autoComplete="current-password" placeholder="Current password" value={pw.current} onChange={set("current")} required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">New password</span>
          <input className={input} type={type} autoComplete="new-password" placeholder="New password (8+ characters, with a number)" value={pw.next} onChange={set("next")} required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">New password again</span>
          <input className={input} type={type} autoComplete="new-password" placeholder="New password again" value={pw.again} onChange={set("again")} required />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={busy} className="rounded-xl bg-forest-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50">
            {busy ? "Changing..." : "Change password"}
          </button>
          <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {show ? "Hide" : "Show"} passwords
          </button>
        </div>
        <Note text={pwNote} />
      </form>

      <p className="mt-6 border-t border-sage-200 pt-5 text-sm">
        <Link to="/delete-account" className="text-red-600 underline">Delete my account</Link>
      </p>
    </div>
  );
}
