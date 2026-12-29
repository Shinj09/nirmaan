import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { Mail, Lock } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import Field from "../components/auth/Field.jsx";
import { Stagger, Item } from "../components/ui/motion.jsx";

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      return setError(error.code === "email_not_confirmed" ? "Please confirm your email address first: open the link we sent you. Look in the spam folder too." : error.message);
    }
    navigate("/dashboard");
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to manage your website and orders."
      footer={<>New here? <Link to="/register" className="font-semibold text-forest-700 hover:underline">Create an account</Link></>}
    >
      <form onSubmit={handleSubmit}>
        <Stagger className="space-y-4">
          {params.get("deleted") === "1" && <Item><p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">Your account is deleted. Thank you for trying NIRMAAN.</p></Item>}
          <Item><Field icon={Mail} type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Item>
          <Item><Field icon={Lock} type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Item>
          <Item className="-my-2 text-right">
            <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-forest-700 hover:underline">Forgot password?</Link>
          </Item>
          {error && (
            <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="text-sm text-red-600">{error}</motion.p>
          )}
          <Item>
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} disabled={busy}
              className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-forest-950 shadow-sm hover:bg-amber-400 disabled:opacity-50">
              {busy ? "Logging in..." : "Log in"}
            </motion.button>
          </Item>
        </Stagger>
      </form>
    </AuthLayout>
  );
}