import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Mail } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import Field from "../components/auth/Field.jsx";
import { Stagger, Item } from "../components/ui/motion.jsx";

// Step 1 of a forgotten password: ask for the email address and send a link.
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error?.status === 429) return setError("Too many emails were asked for. Please wait a while, then try again.");
    if (error) return setError("The email could not be sent. Check the address and your internet, then try again.");
    setSent(true);
  }

  return (
    <AuthLayout
      title={sent ? "Check your email" : "Forgot your password?"}
      subtitle={sent ? "" : "Enter your email and we will send you a link to set a new one."}
      footer={<Link to="/login" className="font-semibold text-forest-700 hover:underline">Back to log in</Link>}
    >
      {sent ? (
        // The same words whether or not the account exists, so nobody can test who uses NIRMAAN.
        <p role="status" className="text-sm text-slate-700">
          If an account uses <strong className="break-all">{email.trim()}</strong>, a link is on its way. It can take a few
          minutes. Look in your spam folder too, and use the newest email.
        </p>
      ) : (
        <form onSubmit={handleSubmit}>
          <Stagger className="space-y-4">
            <Item><Field icon={Mail} type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Item>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <Item>
              <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} disabled={busy}
                className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-forest-950 shadow-sm hover:bg-amber-400 disabled:opacity-50">
                {busy ? "Sending..." : "Send the link"}
              </motion.button>
            </Item>
          </Stagger>
        </form>
      )}
    </AuthLayout>
  );
}
