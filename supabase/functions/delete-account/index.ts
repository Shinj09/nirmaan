// @ts-nocheck
// Deletes the account of the person who is logged in, and nobody else's: the person comes from their token,
// never from the request. Files go first, so if anything fails the account still exists and they can try again.
import { createClient } from "npm:@supabase/supabase-js@2";
import { passwordIsFresh } from "../_shared/fresh-login.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const PAGE = 500;

async function removeFiles(admin, userId: string) {
  // Asks again after each round: removed files are no longer listed.
  for (let round = 0; round < 200; round++) {
    const { data, error } = await admin.rpc("account_files", { p_user: userId }).limit(PAGE);
    if (error) throw error;
    if (!data.length) return;
    let removed = 0;
    for (const [bucket, files] of Object.entries(Object.groupBy(data, (f) => f.bucket))) {
      const gone = await admin.storage.from(bucket).remove(files.map((f) => f.name));
      if (gone.error) throw gone.error;
      removed += gone.data.length;
    }
    if (!removed) throw new Error("some files could not be removed");
  }
  throw new Error("too many files");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return reply({ error: "Please log in again." }, 401);
  if (!passwordIsFresh(token, Math.floor(Date.now() / 1000))) {
    return reply({ error: "Enter your password again to delete your account." }, 403);
  }
  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== "delete-my-account") return reply({ error: "Nothing was deleted." }, 400);
  try {
    await removeFiles(admin, data.user.id);
    const gone = await admin.rpc("delete_account_data", { p_user: data.user.id });
    if (gone.error) throw gone.error;
  } catch (e) {
    console.error("delete-account failed:", e?.message ?? e);
    return reply({ error: "Your account could not be deleted completely. Please try again in a few minutes." }, 500);
  }
  return reply({ deleted: true });
});
