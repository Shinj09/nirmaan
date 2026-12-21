import { useEffect, useRef } from "react";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { useAppearance } from "../../contexts/AppearanceContext.jsx";
import { cleanAppearance, sameAppearance } from "../../lib/appearance.js";

/**
 * Keeps the Customise settings in the person's account (Supabase user metadata), so a new phone or
 * computer opens with the same look. The account wins when someone logs in; after that every change
 * is saved back, a moment after the last tap. These are look-and-feel choices only: user metadata can
 * be changed by the user, so nothing here may ever be used for permissions.
 */
export default function AppearanceSync() {
  const { user } = useAuth();
  const { appearance, replace } = useAppearance();
  const ready = useRef(false);
  const remote = user?.user_metadata?.appearance;

  // On login (or switching account): take the account's settings if it has any.
  useEffect(() => {
    if (!user) return;
    if (remote && !sameAppearance(remote, appearance)) replace(remote);
    ready.current = true;
    // Only when the account changes, not on every setting change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // After a change: save it to the account, unless it already matches.
  useEffect(() => {
    if (!user || !ready.current || (remote && sameAppearance(remote, appearance))) return;
    const timer = setTimeout(() => {
      supabase.auth.updateUser({ data: { appearance: cleanAppearance(appearance) } }).catch(() => {
        // Offline: the setting still works on this device and is saved next time.
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [appearance, remote, user]);

  return null;
}
