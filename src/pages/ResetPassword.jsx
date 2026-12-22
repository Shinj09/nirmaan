import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Lock } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { passwordProblem } from "../lib/team.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import Field from "../components/auth/Field.jsx";
import PageLoading from "../components/common/PageLoading.jsx";
import { Stagger, Item } from "../components/ui/motion.jsx";

// Step 2 of a forgotten password. The form shows only after a real link from the email: being
// logged in is not enough, so a phone left logged in cannot be used to change the password here.
export default function ResetPassword() {
  const navigate = useNavigate();
  const { user, loading, recovering, endRecovery } = useAuth();
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading) return <PageLoading />;

  if (!recovering || !user) {
    return (
      <AuthLayout
        title="This link does not work"
        subtitle="It may be old or already used. Ask for a new one and open the newest email."
        footer={<Link to="/login" className="font-semibold text-forest-700 hover:underline">Back to log in</Link>}
      >
        <Link to="/forgot-password" className="block w-full rounded-xl bg-amber-500 py-3 text-center font-semibold text-forest-950 shadow-sm hover:bg-amber-400">
          Send me a new link
        </Link>
      </AuthLayout>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const problem = passwordProblem(next, again);
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: next });
    if (error) {
      setBusy(false);
      return setError(error.code === "same_password" ? "Choose a password you have not used before." : error.message);
    }
    // Log out every other device, in case someone else knew the old password.
    await supabase.auth.signOut({ scope: "others" });
    navigate("/dashboard", { replace: true });
    endRecovery();
  }

  return (
    <AuthLayout title="Set a new password" subtitle={`For ${user.email}. Your other devices will be logged out.`} footer={null}>
      <form onSubmit={handleSubmit}>
        <Stagger className="space-y-4">
          <Item><Field icon={Lock} type="password" placeholder="New password (8+ characters, with a number)" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></Item>
          <Item><Field icon={Lock} type="password" placeholder="New password again" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required /></Item>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Item>
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} disabled={busy}
              className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-forest-950 shadow-sm hover:bg-amber-400 disabled:opacity-50">
              {busy ? "Saving..." : "Save new password"}
            </motion.button>
          </Item>
        </Stagger>
      </form>
    </AuthLayout>
  );
}
