// @ts-nocheck
// Sends the evening reminders (Web Push): tomorrow's bookings to a salon's team, and school fee dates to parents.
//
// pg_cron calls it every 10 minutes in the evening (run_reminders, migration 0026). Safe to call without a login because
// claim_due_reminders() decides what is due, returns each reminder once, and only between 6 and 9 pm in Nepal: an extra
// call can only do what the clock was about to do. The reply says nothing about what was sent, and the request is not read.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const ok = () => new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });

const shortDay = (day: string) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).replace(",", "");

// No customer or child is named: an alert can show on a locked phone.
function message(r: any) {
  if (r.kind === "bookings") {
    return {
      title: r.count === 1 ? "1 booking tomorrow" : `${r.count} bookings tomorrow`,
      body: "Tap to send each customer a reminder on WhatsApp.",
      url: "/bookings?day=" + r.day + "&b=" + r.business, // b: opens the right business for people in several
      tag: "bookings-" + r.business + "-" + r.day,
    };
  }
  return {
    title: (r.stage === "late" ? "School fees are late" : "School fees are due soon"),
    body: `${r.school}: ${r.period}, due ${shortDay(r.due_on)}. Already paid? The school may not have recorded it yet.`.slice(0, 160),
    url: "/family",
    // Brothers and sisters at one school with the same due date give a phone one alert, not two.
    tag: "fee-" + r.business + "-" + r.stage + "-" + r.due_on,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  // Not set up: claim nothing, so nothing is marked as sent.
  if (!publicKey || !privateKey) return ok();

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await admin.rpc("claim_due_reminders");
    if (error) {
      console.error("claim error", error.message);
      return ok();
    }
    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:alerts@nirmaan.invalid", publicKey, privateKey);
    const jobs = (Array.isArray(data) ? data : []).flatMap((r: any) => {
      const payload = JSON.stringify(message(r));
      return (r.devices ?? []).map((d: any) => ({ d, payload }));
    });
    const gone: string[] = [];
    let failed = 0;
    for (let i = 0; i < jobs.length; i += 25) {
      await Promise.all(jobs.slice(i, i + 25).map(async ({ d, payload }) => {
        try {
          await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, { TTL: 60 * 60 * 12, timeout: 8000 });
        } catch (e) {
          // 404/410: the browser removed this subscription, so stop sending to it.
          if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(d.endpoint);
          else failed += 1;
        }
      }));
    }
    if (gone.length) await admin.rpc("forget_push_endpoints", { p_endpoints: gone });
    if (jobs.length) console.log(`reminders: ${jobs.length} alerts, ${gone.length} old devices, ${failed} failed`);
  } catch (e) {
    console.error("reminders failed", String(e).slice(0, 200));
  }
  return ok();
});
