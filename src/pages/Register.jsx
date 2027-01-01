import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Mail, Lock, User } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { authMessage } from "../lib/authMessage.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { passwordProblem } from "../lib/team.js";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import Field from "../components/auth/Field.jsx";
import { Stagger, Item } from "../components/ui/motion.jsx";

export default function Register() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState(""); // set when the email address must be confirmed first

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    const problem = passwordProblem(password, password);
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    setBusy(false);
    if (error) return setError(authMessage(error));
    if (data.session) navigate("/dashboard");
    else setSentTo(email);
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" subtitle="One more step before you can log in." footer={<Link to="/login" className="font-semibold text-forest-700 hover:underline">Go to log in</Link>}>
        <p role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-800">
          We sent a link to <b className="break-all">{sentTo}</b>. Open it to confirm your address. Look in the spam folder too. If you already have an account with this address, just log in.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="It takes a minute. Then tell us about your business."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-forest-700 hover:underline">Log in</Link></>}
    >
      <form onSubmit={handleSubmit}>
        <Stagger className="space-y-4">
          <Item><Field icon={User} placeholder="Full name" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Item>
          <Item><Field icon={Mail} type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Item>
          <Item><Field icon={Lock} type="password" placeholder="Password (8+ characters, with a number)" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></Item>
          {error && (
            <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="text-sm text-red-600">{error}</motion.p>
          )}
          <Item>
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} disabled={busy}
              className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-forest-950 shadow-sm hover:bg-amber-400 disabled:opacity-50">
              {busy ? "Creating..." : "Create account"}
            </motion.button>
          </Item>
        </Stagger>
      </form>
    </AuthLayout>
  );
}