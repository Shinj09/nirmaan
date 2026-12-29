import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";

/**
 * Whether this person may confirm payments: the owner and admins always, staff unless the owner switched that off.
 * Only for showing the right buttons. The database decides again (can_check_payments).
 * @param {{ id: string } | null | undefined} business @param {string} role @returns {boolean | null} null while it is not known
 */
export function usePaymentRights(business, role) {
  const admin = role === "owner" || role === "admin";
  const [staff, setStaff] = useState(/** @type {boolean | null} */ (null));
  const id = business?.id;
  useEffect(() => {
    if (admin || !id) return;
    let open = true;
    supabase.from("payment_settings").select("staff_confirm").eq("business_id", id).maybeSingle().then(({ data, error }) => open && setStaff(error ? false : data?.staff_confirm ?? true));
    return () => { open = false; };
  }, [admin, id]);
  return admin ? true : staff;
}
