// Turns enquiry alerts on or off for THIS browser (phone or computer).
import { supabase } from "./supabase.js";

/** Browsers that can receive alerts. iPhones need the site added to the Home Screen first. */
export function alertsSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** @param {string} businessId @returns {Promise<"unsupported" | "blocked" | "on" | "off">} */
export async function alertStatus(businessId) {
  if (!alertsSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub || !supabase) return "off";
  const { data } = await supabase
    .from("push_subscriptions")
    .select("id")
    .eq("business_id", businessId)
    .eq("endpoint", sub.endpoint)
    .limit(1);
  return data && data.length ? "on" : "off";
}

/** The push service wants the key as bytes, the server gives it as URL-safe base64. */
export function keyToBytes(base64) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** @returns {Promise<{ok: true} | {ok: false, error: string}>} */
export async function turnOnAlerts(businessId) {
  if (!alertsSupported() || !supabase) return { ok: false, error: "This browser cannot show alerts." };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, error: "Alerts were not allowed. You can allow them in the browser's site settings." };

  const { data: keyData, error: keyError } = await supabase.functions.invoke("notify-enquiry", { body: { action: "key" } });
  if (keyError || typeof keyData?.publicKey !== "string") return { ok: false, error: "Alerts are not set up on the server yet." };

  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(keyData.publicKey) });
  }
  const json = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert(
    { business_id: businessId, endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth },
    { onConflict: "business_id,endpoint", ignoreDuplicates: true },
  );
  if (error) return { ok: false, error: "Could not save this device. Please try again." };
  return { ok: true };
}

export async function turnOffAlerts(businessId) {
  if (!alertsSupported() || !supabase) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("business_id", businessId).eq("endpoint", sub.endpoint);
}
