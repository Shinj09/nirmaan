// @ts-nocheck
// The chat bot on a business's website. Visitors are not logged in: bot_context() decides whether this shop has a bot,
// counts the message, and returns only what the public website shows. Nothing said here is stored, and no order is made.
import { createClient } from "npm:@supabase/supabase-js@2";
import { ANSWER_SCHEMA, cleanCart, cleanMessages, cleanServices, languageOf, pickItems, readAnswer, systemPrompt } from "../_shared/order-bot.ts";
import { firstGood, NoAnswer } from "../_shared/second-try.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
// The website shows "message" to the visitor.
const refuse = (message: string, status: number) => reply({ message }, status);
const limit = (name: string, usual: number) => {
  const n = Number(Deno.env.get(name) ?? usual);
  return Number.isInteger(n) && n >= 0 ? n : usual;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return refuse("Method not allowed.", 405);
  try {
    // Kill switch: set SHOP_BOT_ENABLED=false to stop every bot without a new deploy.
    if ((Deno.env.get("SHOP_BOT_ENABLED") ?? "true").toLowerCase() === "false") return refuse("The chat bot is switched off right now.", 503);

    const input = await req.json().catch(() => null);
    const messages = cleanMessages(input?.messages);
    if (typeof input?.slug !== "string" || input.slug.length > 100 || messages.length === 0) return refuse("Please type a question.", 400);

    const apiKey = Deno.env.get("GEMINI_API_KEY_CHAT") ?? Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return refuse("The chat bot is not set up yet.", 500);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: shop, error } = await admin.rpc("bot_context", {
      p_slug: input.slug,
      p_address: (req.headers.get("cf-connecting-ip") ?? (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim()) || "",
      p_visitor_limit: limit("BOT_VISITOR_LIMIT", 30),
      p_shop_limit: limit("BOT_SHOP_LIMIT", 300),
      p_total_limit: limit("BOT_DAILY_LIMIT", 1500),
    });
    if (error) {
      console.error("context error", error.message);
      return refuse("The chat bot is not available right now.", 500);
    }
    if (shop.verdict === "off") return refuse("This website has no chat bot.", 404);
    if (shop.verdict === "visitor") return refuse("You have sent many messages. Please try again in an hour, or contact us directly.", 429);
    if (shop.verdict !== "ok") return refuse("The chat bot is very busy today. You can still use the rest of the website.", 429);

    const items = pickItems(shop.products, messages);
    const lang = languageOf(messages);
    const cart = shop.orders === false ? [] : cleanCart(input.cart, items);
    const model = Deno.env.get("GEMINI_BOT_MODEL") ?? Deno.env.get("GEMINI_CHAT_MODEL") ?? Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt(shop, items, shop.products.length, cart, lang) }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text }] })),
      generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json", responseSchema: ANSWER_SCHEMA },
    });
    const ask = async (signal: AbortSignal) => {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, body, signal });
      if (!res.ok) {
        await res.body?.cancel();
        throw new NoAnswer("google " + res.status, res.status, res.status >= 500 || res.status === 408);
      }
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
      const answer = readAnswer(text, items, cart, lang, cleanServices(shop), shop.orders !== false);
      if (!answer) throw new NoAnswer("unreadable answer, finish reason " + String(data?.candidates?.[0]?.finishReason ?? "none").slice(0, 40));
      return answer;
    };
    let answer;
    try {
      // The reasons name what went wrong, never the visitor's words.
      answer = await firstGood(ask, { onFail: (reason, attempt) => console.error(`bot attempt ${attempt}: ${reason}`) });
    } catch (err) {
      if (err instanceof NoAnswer && err.message.startsWith("unreadable")) return refuse("Sorry, I did not get that. Please say it another way.", 502);
      return refuse("The chat bot is busy. Please try again in a minute.", err?.status === 429 ? 429 : 502);
    }
    return reply(answer);
  } catch (err) {
    // Never the visitor's words, only what went wrong.
    console.error("unexpected", err?.name ?? "error");
    return refuse("Something went wrong. Please try again.", 500);
  }
});
