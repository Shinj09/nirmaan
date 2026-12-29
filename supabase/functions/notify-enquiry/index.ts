// @ts-nocheck
// Sends a phone/computer alert (Web Push) to a business's team when a new enquiry, salon booking request or order arrives.
//
// Called by the public website right after submit_enquiry or request_booking succeeds, with only the new row's id
// ({id} for an enquiry, {booking} for a booking request, {order} with an order's secret link token).
// Safe to call without a login because:
//  - the id is a random UUID that only the sender's browser knows;
//  - claim_enquiry_alert(), claim_booking_alert() and claim_order_alert() work once per row and only within 10 minutes of it being sent;
//  - the reply never says whether anything was sent, and contains no enquiry data.
// It also answers {"action":"key"} with the PUBLIC VAPID key the dashboard needs to subscribe.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const TITLES: Record<string, string> = {
  admission: "New admission enquiry",
  consultation: "New consultation request",
  enquiry: "New enquiry",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:alerts@nirmaan.invalid";
  const input = await req.json().catch(() => null);

  if (input?.action === "key") {
    return publicKey ? reply({ publicKey }) : reply({ error: "Alerts are not set up yet." }, 503);
  }
  if (!publicKey || !privateKey) return reply({ ok: true }); // not set up: the enquiry itself is already saved
  const booking = input?.booking !== undefined;
  const order = !booking && input?.order !== undefined;
  const id = booking ? input.booking : order ? input.order : input?.id;
  if (typeof id !== "string" || !UUID.test(id)) return reply({ error: "Bad request" }, 400);

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: alert, error } = order
      ? await admin.rpc("claim_order_alert", { p_token: id })
      : await admin.rpc(booking ? "claim_booking_alert" : "claim_enquiry_alert", { p_id: id });
    if (error) {
      console.error("claim error", error.message);
      return reply({ ok: true });
    }
    if (!alert || !Array.isArray(alert.devices) || alert.devices.length === 0) return reply({ ok: true });

    // Someone may belong to several businesses: the alert opens the right one. Without an answer it still opens the page.
    const { data: row } = await admin.from(order ? "orders" : booking ? "bookings" : "enquiries")
      .select("business_id").eq(order ? "track_token" : "id", id).maybeSingle();
    const b = row?.business_id ? "?b=" + row.business_id : "";

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const payload = JSON.stringify(order ? {
      title: (alert.check_payment ? "Check payment for order #" : "New order #") + alert.order_no,
      body: [alert.name, "Rs. " + alert.total].filter(Boolean).join(" · ").slice(0, 140),
      url: (alert.check_payment ? "/payments" : "/orders") + b,
      tag: "order-" + alert.order_no, // never the token: it opens the customer's order page
    } : {
      title: booking ? "New booking request" : TITLES[alert.kind] ?? TITLES.enquiry,
      body: (booking ? [alert.name, alert.service, alert.at] : [alert.name, alert.subject]).filter(Boolean).join(" · ").slice(0, 140),
      url: (booking ? "/bookings" : "/enquiries") + b,
      tag: (booking ? "booking-" : "enquiry-") + id,
    });

    const gone: string[] = [];
    await Promise.all(
      alert.devices.slice(0, 50).map(async (d: any) => {
        try {
          await webpush.sendNotification(
            { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
            payload,
            { TTL: 60 * 60 * 24, urgency: "high", timeout: 8000 },
          );
        } catch (e) {
          // 404/410: the browser removed this subscription, so stop sending to it.
          if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(d.endpoint);
          else console.error("push failed", e?.statusCode ?? String(e).slice(0, 120));
        }
      }),
    );
    if (gone.length) await admin.rpc("forget_push_endpoints", { p_endpoints: gone });
    return reply({ ok: true });
  } catch (e) {
    console.error("notify failed", String(e).slice(0, 200));
    return reply({ ok: true });
  }
});
