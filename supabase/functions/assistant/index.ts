// @ts-nocheck
// The in-app assistant behind the floating button. It reads the business's data WITH THE
// PERSON'S OWN LOGIN (so database rules decide what they can see), answers questions, and may
// SUGGEST one change. It never changes anything itself: the app shows the suggestion, the person
// confirms, and the app makes the change with their login, where the database checks their role.
import { createClient } from "npm:@supabase/supabase-js@2";
import { clip, parseModelJson, validateImages } from "../_shared/ai-clean.ts";
import { cleanDayBook, DAY_BOOK_SYSTEM } from "../_shared/day-book.ts";
import { cleanList, LISTS, listSystem } from "../_shared/school-lists.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Must match PAGE_PATHS in src/lib/assistantActions.js; the app also drops pages the person's menu lacks.
const PAGES = [
  "dashboard", "orders", "enquiries", "items", "people", "attendance", "editor", "ai", "settings", "share",
  "messages", "classes", "marks", "notices", "calendar", "fees", "admissions", "sales", "analytics",
];
// Their photos show the names of children. Those go to the AI only through mode "list", which the owner must switch on.
const SCHOOLS = ["school", "college", "coaching / tuition", "education"];

const SYSTEM = `You are the NIRMAAN assistant inside a small business's dashboard in Nepal. You help the owner and their team.
Reply ONLY with JSON: { "reply": "...", "quickReplies": ["..."], "action": null or one action }.

What you know is ONLY in <business>, <items>, <orders>, <enquiries>, <staff_today> and <students_today> below. If the answer is not there, say you cannot see that yet. Never invent numbers, names or orders.
Be brief and warm: at most 3 short sentences, plain words. Prices are in Nepali rupees (Rs.). Reply in the language the person writes in (English or Nepali).

Actions (suggest at most one; the app asks the person to confirm before anything changes):
- Add an item to the list (products, menu dishes, programmes, courses, services, packages):
  { "type": "add_item", "name": "max 100 chars", "price": number, "category": "max 60 chars", "description": "max 300 chars", "usePhoto": true or false }
  If a photo is attached, read it: name, price if visible, and a short factual description. Set usePhoto true when the photo shows the item.
  If the price is unknown, ASK for it instead of guessing (action null).
- Change an item: { "type": "edit_item", "itemId": "label like i3", "changes": { "name"?, "price"?, "category"?, "description"?, "available"? true/false } }
  Only use labels from <items>. "Out of stock", "sold out" or "not available" means available false; "back in stock" means available true.
  A sold-out item stays on the website, greyed out, and cannot be ordered. You cannot hide or show items: for an item marked HIDDEN, tell the owner to use the Menu page.
  You also cannot set or see an item's was-price, brand, badge (New, Best seller, Limited) or extra photos (up to 5 in all): the owner or an admin sets those on the items page, so offer to open "items".
  "pieces" in <items> is how many are left of each size and colour. You cannot change pieces, sizes, colours or size charts: offer to open "items".
- Read a day book: { "type": "read_daybook" }
  Whenever the attached photo shows a page of accounts (day book, khata, rokad, cash book, a list of money in and out), whatever the person wrote with it. Do not read the numbers yourself; just say you will read the page now. Not for a menu or price list, and never for a school.
- Read a menu or price list: { "type": "read_menu" }
  When the attached photo shows a menu, price list or catalogue page with SEVERAL items. Do not list the items yourself; just say you will read them now. For ONE product or dish, use add_item.
- Open a page: { "type": "open", "page": one of ${PAGES.join(", ")} }

Rules:
- <role> staff may NOT add or change items: tell them politely that an owner or admin can, and offer to open orders or enquiries instead.
- You cannot delete anything, change the website design, invite people or change passwords. For the website say they can use the AI website builder ("open" page "ai"); for team and passwords, Settings.
- <staff_today> lists each employee or teacher with today's attendance ("not marked" means nobody has marked them yet; never call that absent).
- <students_today> has only COUNTS per class. You never see student names: for names, offer to open "attendance".
- To add or edit people, or mark attendance, offer to open "people" or "attendance"; you cannot do these yourself yet.
- Schools (and colleges and coaching centres) also have pages for messages (the staff room, class chats and parent chats), classes, marks, notices, the school calendar, fees and admissions; fees and admissions are for the owner and admins only. You cannot see what is in these pages: offer to open the right one. Never offer them to a business that is not a school.
- The page "sales" records a sale at the counter (not for schools). The page "analytics" (owner and admins) shows what sells most, and the journal, ledger, profit and loss and other books. You cannot see these numbers: offer to open the page.
- You do not see customer names, phones or addresses; for those, offer to open Orders or Enquiries.
- In a school, never read or repeat names from a photo of a student, staff, marks or attendance list. Say that the pages People, Classes, Marks and Attendance have a "From a photo" button for it (the owner switches it on in Settings), and offer to open the right page.
- quickReplies: 0 to 3 short follow-ups (max 4 words each).`;

function since(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return mins + " min ago";
  if (mins < 1440) return Math.round(mins / 60) + " h ago";
  return Math.round(mins / 1440) + " days ago";
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function callGemini(system: string, contents: unknown[], withPhoto: boolean, settings: Record<string, number> = {}) {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) throw new HttpError(500, "AI is not set up yet.");
  const model = (withPhoto ? Deno.env.get("GEMINI_VISION_MODEL") : null) ?? Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.3, maxOutputTokens: 900, responseMimeType: "application/json", ...settings },
      }),
      signal: AbortSignal.timeout(settings.maxOutputTokens ? 90000 : withPhoto ? 45000 : 30000),
    },
  );
  if (!res.ok) {
    console.error("gemini error", res.status, (await res.text()).slice(0, 300));
    if (res.status === 429) throw new HttpError(429, "The AI is busy right now. Wait a minute and try again.");
    throw new HttpError(502, "The AI had a problem. Please try again.");
  }
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
  const parsed = parseModelJson(text);
  if (!parsed) throw new HttpError(502, "The AI gave an unreadable answer. Please try again.");
  return parsed;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return reply({ error: "Please log in again." }, 401);
    // The person's own login: every read below goes through the database's rules.
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError || !userData.user) return reply({ error: "Please log in again." }, 401);

    const input = await req.json().catch(() => null);
    const businessId = input?.business_id;
    if (typeof businessId !== "string" || !/^[0-9a-f-]{36}$/i.test(businessId)) return reply({ error: "Missing business." }, 400);
    const dayBook = input?.mode === "daybook";
    const listKind = input?.mode === "list" ? String(input?.list ?? "") : "";
    if (input?.mode === "list" && !LISTS.includes(listKind)) return reply({ error: "Unknown kind of list." }, 400);
    const messages = (Array.isArray(input?.messages) ? input.messages : [])
      .slice(-16)
      .map((m: any) => ({ role: m?.role === "assistant" ? "model" : "user", text: clip(m?.text, 600) }))
      .filter((m: any) => m.text);
    if (!dayBook && !listKind && (messages.length === 0 || messages[messages.length - 1].role !== "user")) return reply({ error: "Please type a message." }, 400);
    let photo = null;
    if (input?.photo) {
      const v = validateImages([input.photo], { min: 1, max: 1 });
      if (!v.ok) return reply({ error: v.error }, 400);
      photo = v.images[0];
    }

    if ((dayBook || listKind) && !photo) return reply({ error: "Please add a photo of the page." }, 400);

    const [{ data: role }, { data: business }] = await Promise.all([
      db.rpc("my_role", { bid: businessId }),
      db.from("businesses").select("name, business_type, location").eq("id", businessId).maybeSingle(),
    ]);
    if (!role || !business) return reply({ error: "Business not found." }, 404);

    const school = SCHOOLS.includes(String(business.business_type ?? "").toLowerCase());
    if (dayBook && role !== "owner" && role !== "admin") return reply({ error: "Only the owner and admins can add to the books." }, 403);
    if (dayBook && school) return reply({ error: "I do not read day books of schools, because they hold students' names. Record fees under Fees." }, 400);

    // A school's list. Only the photo is sent, with the name of the column or day to read: never the school's own list.
    // The photo is not stored and nothing is saved here. The database checks the person, the owner's switch and the limit.
    if (listKind) {
      const { data: verdict, error } = await db.rpc("claim_list_photo", { p_business: businessId, p_list: listKind });
      if (error) return reply({ error: "Could not start. Please try again." }, 500);
      if (verdict === "off") return reply({ error: "Reading photos of school lists is switched off. The owner can switch it on in Settings." }, 403);
      if (verdict === "limit") return reply({ error: "Your school has read its 60 photos for today. Try again tomorrow." }, 429);
      if (verdict !== "ok") return reply({ error: "Only the owner and admins can add people." }, 403);
      const wanted = clip(input?.wanted, 160).replace(/[<>]/g, "");
      const parts = [{ text: (wanted ? "<wanted>" + wanted + "</wanted>\n" : "") + "Copy this page." }, { inline_data: { mime_type: photo.mime, data: photo.data } }];
      return reply({ page: cleanList(listKind, await callGemini(listSystem(listKind), [{ role: "user", parts }], true, { temperature: 0, maxOutputTokens: 8192 })) });
    }

    const { data: allowed, error: claimError } = await db.rpc("claim_assistant_turn", { p_business: businessId });
    if (claimError) return reply({ error: "Could not start. Please try again." }, 500);
    if (!allowed) return reply({ error: "The assistant has reached today's limit for your business. Try again tomorrow." }, 429);

    // Only the photo is sent for this, nothing else about the business. The photo is not stored, and nothing is saved here.
    if (dayBook) {
      const page = await callGemini(DAY_BOOK_SYSTEM, [{ role: "user", parts: [{ text: "Copy this page." }, { inline_data: { mime_type: photo.mime, data: photo.data } }] }], true, { temperature: 0, maxOutputTokens: 8192 });
      return reply({ page: cleanDayBook(page) });
    }

    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    // "Today" in Nepal (UTC+5:45), the same calendar day the Attendance page uses there.
    const nepalDay = new Date(Date.now() + 345 * 60000).toISOString().slice(0, 10);
    const [items, orders, ordersNew, ordersToday, enquiries, enquiriesNew, people, marks] = await Promise.all([
      db.from("products").select("id, name, price, category, is_available, in_stock, product_variants(size, colour, stock)").eq("business_id", businessId).order("sort_order").order("created_at").limit(80),
      db.from("orders").select("order_no, total, status, created_at").eq("business_id", businessId).neq("status", "awaiting_payment").order("created_at", { ascending: false }).limit(8),
      db.from("orders").select("id", { count: "exact", head: true }).eq("business_id", businessId).in("status", ["new", "payment_check"]),
      db.from("orders").select("id", { count: "exact", head: true }).eq("business_id", businessId).neq("status", "awaiting_payment").gte("created_at", dayStart.toISOString()),
      db.from("enquiries").select("kind, subject, status, created_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(8),
      db.from("enquiries").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("status", "new"),
      db.from("people").select("id, kind, full_name, position, class_name").eq("business_id", businessId).eq("active", true).limit(3000),
      db.from("attendance").select("person_id, status").eq("business_id", businessId).eq("day", nepalDay).limit(5000),
    ]);
    const statusOf = new Map((marks.data ?? []).map((m: any) => [m.person_id, m.status]));
    const everyone = people.data ?? [];
    // Staff names and positions are sent so a principal can ask "which teacher is absent?".
    // Students are children: only per-class counts leave our servers, never their names.
    const staffLines = everyone.filter((p: any) => p.kind === "staff").slice(0, 120).map((p: any) =>
      p.full_name + (p.position ? " | " + p.position : "") + (p.class_name ? " | class teacher " + p.class_name : "") + " | " + (statusOf.get(p.id) ?? "not marked"));
    const perClass = new Map<string, Record<string, number>>();
    for (const p of everyone.filter((x: any) => x.kind === "student")) {
      const c = perClass.get(p.class_name) ?? { total: 0, present: 0, absent: 0, late: 0, leave: 0, not_marked: 0 };
      c.total += 1;
      const s = statusOf.get(p.id) ?? "not_marked";
      c[s] = (c[s] ?? 0) + 1;
      perClass.set(p.class_name, c);
    }
    const classLines = [...perClass.entries()].slice(0, 40).map(([cls, c]) =>
      cls + ": " + c.total + " students | present " + c.present + " | absent " + c.absent + " | late " + c.late + " | leave " + c.leave + " | not marked " + c.not_marked);
    const list = items.data ?? [];
    // The model sees short labels (i1, i2...), never database ids, and no customer names or phones:
    // free AI plans may keep what they are sent.
    const itemLines = list.map((p: any, i: number) =>
      "i" + (i + 1) + ": " + p.name + " | Rs. " + p.price + (p.category ? " | " + p.category : "") +
      (p.is_available ? "" : " | HIDDEN") + (p.in_stock === false ? " | SOLD OUT" : "") +
      (p.product_variants?.length ? " | pieces: " + p.product_variants.slice(0, 60).map((v: any) => [v.size, v.colour].filter(Boolean).join(" ") + " " + v.stock).join(", ") : ""));
    const orderLines = (orders.data ?? []).map((o: any) =>
      "#" + o.order_no + " | Rs. " + o.total + " | " + o.status + " | " + since(o.created_at));
    const enquiryLines = (enquiries.data ?? []).map((e: any) =>
      e.kind + (e.subject ? " about " + e.subject : "") + " | " + e.status + " | " + since(e.created_at));

    const context =
      "<role>" + role + "</role>\n" +
      "<business>" + business.name + " | type: " + (business.business_type || "other") + (business.location ? " | " + business.location : "") +
      " | today: " + new Date().toDateString() + "</business>\n" +
      "<items count=\"" + list.length + "\">\n" + (itemLines.join("\n") || "none yet") + "\n</items>\n" +
      "<orders new=\"" + (ordersNew.count ?? 0) + "\" today=\"" + (ordersToday.count ?? 0) + "\" latest=\"8\">\n" + (orderLines.join("\n") || "none") + "\n</orders>\n" +
      "<enquiries new=\"" + (enquiriesNew.count ?? 0) + "\" latest=\"8\">\n" + (enquiryLines.join("\n") || "none") + "\n</enquiries>\n" +
      "<staff_today day=\"" + nepalDay + "\">\n" + (staffLines.join("\n") || "none added") + "\n</staff_today>\n" +
      "<students_today>\n" + (classLines.join("\n") || "none added") + "\n</students_today>\n" +
      "<photo_attached>" + (photo ? "yes" : "no") + "</photo_attached>";

    const contents = messages.map((m: any) => ({ role: m.role, parts: [{ text: m.text }] }));
    if (photo) contents[contents.length - 1].parts.push({ inline_data: { mime_type: photo.mime, data: photo.data } });
    const parsed = await callGemini(SYSTEM + "\n\n" + context, contents, !!photo);

    // Light cleaning here; the app checks every field again before showing a confirm card.
    let action = parsed?.action && typeof parsed.action === "object" ? parsed.action : null;
    if (action?.type === "edit_item") {
      const m = /^i(\d{1,3})$/.exec(String(action.itemId ?? ""));
      const target = m ? list[Number(m[1]) - 1] : null;
      action = target ? { ...action, itemId: target.id } : null;
    }
    if (action && role === "staff" && action.type !== "open") action = null;
    if (action?.type === "read_daybook" && (!photo || school)) action = null;
    if (action?.type === "read_menu" && !photo) action = null;
    const text = clip(parsed?.reply, 600) || "Sorry, I did not get that. Could you say it another way?";
    const quickReplies = Array.isArray(parsed?.quickReplies) ? parsed.quickReplies.map((q: unknown) => clip(q, 30)).filter(Boolean).slice(0, 3) : [];
    return reply({ reply: text, quickReplies, action });
  } catch (e) {
    if (e instanceof HttpError) return reply({ error: e.message }, e.status);
    console.error("assistant failed", e?.message);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
});
