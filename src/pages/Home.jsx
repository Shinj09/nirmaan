import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase.js";

export default function Register() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) navigate("/dashboard");
    else setError("Account created, but email confirmation is still ON in Supabase.");
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-sm bg-white border rounded-xl p-6 space-y-4">
        <h1 className="text-2xl font-bold">Create your account</h1>
        <input className="w-full border rounded-md px-3 py-2" placeholder="Full name"
          value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <input className="w-full border rounded-md px-3 py-2" type="email" placeholder="Email"
          value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full border rounded-md px-3 py-2" type="password" placeholder="Password (min 6 characters)"
          value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="w-full bg-slate-900 text-white rounded-md py-2 disabled:opacity-50">
          {busy ? "Creating..." : "Register"}
        </button>
        <p className="text-sm text-slate-600">
          Already have an account? <Link to="/login" className="underline">Log in</Link>
        </p>
      </form>
    </main>
  );
}