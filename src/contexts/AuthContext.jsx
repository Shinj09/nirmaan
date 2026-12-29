import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { resetLinkAccepted, supabase } from "../lib/supabase.js";
import { forgetRows } from "../lib/workspace.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const navigate = useNavigate();
  const goTo = useRef(navigate);
  goTo.current = navigate;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "SIGNED_OUT") forgetRows();
      setSession(newSession);
    });
    // Only the tab that opened the link from the email moves to the new-password page.
    let open = true;
    resetLinkAccepted.then(() => {
      if (!open) return;
      setRecovering(true);
      goTo.current("/reset-password", { replace: true });
    });
    return () => {
      open = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = {
    session,
    user: session?.user ?? null,
    loading,
    recovering,
    endRecovery: () => setRecovering(false),
    signOut: () => supabase.auth.signOut(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}