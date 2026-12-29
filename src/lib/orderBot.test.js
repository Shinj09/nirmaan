import { describe, expect, it } from "vitest";
import { cleanCart, cleanMessages, hidePersonal, languageOf, pickItems, pricesAreReal, readAnswer, systemPrompt } from "../../supabase/functions/_shared/order-bot.ts";

const momo = { id: "p1", name: "Chicken momo", price: 180, description: "10 pieces", options: [] };
const tea = { id: "p2", name: "Tea", price: 40, in_stock: false, options: [] };
const kurta = { id: "p3", name: "Kurta", price: 1500, compare_at_price: 2000, options: [{ id: "v1", size: "M", colour: "Red", left: 2 }, { id: "v2", size: "L", colour: "", left: 0 }] };
const items = [momo, tea, kurta];
const read = (/** @type {any} */ answer, /** @type {any[]} */ cart = [], lang = /** @type {"en" | "ne" | "roman"} */ ("en")) => readAnswer(JSON.stringify(answer), items, cart, lang);

describe("what the AI is told", () => {
  it("has no phone numbers or email addresses, in either script", () => {
    expect(hidePersonal("Call +977 980-0000001 or me@x.com")).toBe("Call [number removed] or [email removed]");
    expect(hidePersonal("मेरो नम्बर ९८०००००००१")).toBe("मेरो नम्बर [number removed]");
    expect(hidePersonal("2 plates, 1,500 rupees")).toBe("2 plates, 1,500 rupees");
  });

  it("starts and ends with the visitor and stays short", () => {
    expect(cleanMessages([{ role: "assistant", text: "hello" }, { role: "system", text: "momo?" }])).toEqual([{ role: "user", text: "momo?" }]);
    expect(cleanMessages([{ role: "user", text: "a" }, { role: "assistant", text: "b" }])).toEqual([]);
    expect(cleanMessages("x")).toEqual([]);
    expect(cleanMessages([{ role: "user", text: "a".repeat(999) }])[0].text).toHaveLength(400);
  });

  it("numbers the items and never shows their ids", () => {
    const prompt = systemPrompt({ name: "Shop", type: "shop", hours: { rows: [{ day: "Sunday", time: "10-6" }] } }, items, 3, [{ product_id: "p3", variant_id: "v1", quantity: 1 }]);
    expect(prompt).toContain("1. Chicken momo | Rs. 180");
    expect(prompt).toContain("2. Tea | Rs. 40 | SOLD OUT");
    expect(prompt).toContain("a = M, Red (2 left); b = L (sold out)");
    expect(prompt).toContain("CART NOW: 1 x item 3 choice a");
    expect(prompt).not.toMatch(/\bp1\b|\bv1\b/);
  });

  it("keeps the items the visitor talks about when a shop has hundreds", () => {
    const many = Array.from({ length: 400 }, (_, i) => ({ id: "x" + i, name: i === 390 ? "Blue umbrella" : "Thing " + i, price: 5 }));
    const picked = pickItems(many, [{ role: "user", text: "umbrella cha?" }]);
    expect(picked).toHaveLength(150);
    expect(picked[0].id).toBe("x390");
  });
});

describe("the visitor's language", () => {
  const lang = (/** @type {string[]} */ ...texts) => languageOf(texts.flatMap((text) => [{ role: "assistant", text: "Namaste hajur, kati chahiyo?" }, { role: "user", text }]));

  it.each(["k k cha?", "haircut kati ho?", "ali sasto ma garnu na, Rs. 100 ma", "bholi 3 baje khali cha?", "hoina, 3 ota", "euta momo pathaidinu na dai", "delivery kati lagcha?", "M size ko xa?", "momo ko price k ho"])("sees Nepali in English letters: %s", (text) => {
    expect(lang(text)).toBe("roman");
  });
  it.each(["Do you have chicken momo?", "How much is a haircut", "2 momo please", "Is it open on Sunday?", "Can I have one more", "What is popular?"])("sees English: %s", (text) => {
    expect(lang(text)).toBe("en");
  });
  it("sees Devanagari, and keeps the language through short answers", () => {
    expect(lang("तपाईंहरू कहाँ हुनुहुन्छ?")).toBe("ne");
    expect(lang("momo kati ho?", "2")).toBe("roman");
    expect(lang("momo kati ho?", "ok M")).toBe("roman");
    expect(lang("momo kati ho?", "I want two plates please")).toBe("en");
    expect(lang("2")).toBe("en");
  });
  it("is told to the AI and used for our own sentences", () => {
    expect(systemPrompt({ name: "S" }, items, 3, [], "roman")).toMatch(/LANGUAGE: The visitor writes Nepali in English letters[^\n]*$/);
    expect(read({ reply: "Added", cart: [{ item: 2, quantity: 1 }] }, [], "roman")?.reply).toBe("Maaf garnuhos, Tea sakiyo.");
    expect(read({ reply: "Rs. 1 ma huncha", cart: [] }, [], "roman")?.reply).toMatch(/Thyakkai mulya/);
  });
  it("shows examples only in the visitor's own script", () => {
    const examples = (/** @type {"en" | "ne" | "roman"} */ lang) => systemPrompt({ name: "S" }, items, 3, [], lang).split("EXAMPLES")[1].split("FACTS")[0];
    expect(examples("ne")).toMatch(/[\u0900-\u097f]/);
    expect(examples("ne")).not.toMatch(/hajur|sodhnuhos|Sorry/);
    expect(examples("roman")).toMatch(/hajur/);
    expect(examples("roman")).not.toMatch(/[\u0900-\u097f]|Sorry/);
    expect(examples("en")).not.toMatch(/[\u0900-\u097f]|hajur/);
  });
  it("does not let an empty list mean that the business has nothing", () => {
    const empty = systemPrompt({ name: "S" }, [], 0, [], "roman");
    expect(empty).toContain("has not listed its products, services or prices yet");
    expect(empty).not.toMatch(/k k cha\?|cart ma rakhe/);
    expect(systemPrompt({ name: "S" }, items, 3, [], "roman")).not.toContain("has not listed");
    expect(systemPrompt({ name: "S", services: [{ name: "Haircut", price: 500, minutes: 30 }] }, [], 0, [])).not.toContain("has not listed");
    // A search that found nothing is not an empty shop.
    expect(systemPrompt({ name: "S" }, [], 90, [])).not.toContain("has not listed");
  });
  it("gives no example price that the AI could repeat", () => {
    const rules = systemPrompt({ name: "S" }, [], 0, []);
    expect(rules.match(/Rs\. \d+/g)).toEqual(["Rs. 180"]); // the format, blocked by the price check unless it is real
  });
});

describe("a business with an open booking page", () => {
  const services = [{ id: "s1", name: "Haircut", price: 500, minutes: 30, description: "" }, { id: "s2", name: "Bridal", price: null, minutes: 120, description: "" }];
  const salon = { name: "Glow", type: "beauty salon", orders: false, services };

  it("tells the AI its services, without their ids, and that nobody can order", () => {
    const prompt = systemPrompt(salon, items, 3, []);
    expect(prompt).toContain("- Haircut | Rs. 500 | 30 minutes");
    expect(prompt).toContain("- Bridal | price: ask the business | 120 minutes");
    expect(prompt).toContain("Online orders are switched off");
    expect(prompt).not.toContain("s1");
    expect(prompt).not.toContain("cart ma rakhe");
    expect(systemPrompt({ name: "Shop" }, items, 3, [])).not.toContain("Book a time");
  });

  it("allows the real price of a service, and no other", () => {
    const answer = (/** @type {string} */ reply) => readAnswer(JSON.stringify({ reply, cart: [] }), items, [], "en", services)?.reply;
    expect(answer("Haircut is Rs. 500.")).toBe("Haircut is Rs. 500.");
    expect(answer("Haircut is Rs. 300.")).toMatch(/exact prices/);
    expect(answer("Bridal is Rs. 0.")).toMatch(/exact prices/);
  });

  it("puts nothing in a cart that does not exist", () => {
    expect(readAnswer(JSON.stringify({ reply: "Please contact us.", cart: [{ item: 1, quantity: 1 }, { item: 2, quantity: 1 }] }), items, [], "en", services, false)).toEqual({ reply: "Please contact us.", items: [] });
  });
});

describe("what comes out of the AI's answer", () => {
  it("turns numbers into real items", () => {
    expect(read({ reply: "Added.", cart: [{ item: 1, quantity: 2 }, { item: 3, choice: "a", quantity: 1 }] })).toEqual({
      reply: "Added.", items: [{ product_id: "p1", quantity: 2 }, { product_id: "p3", variant_id: "v1", quantity: 1 }],
    });
    expect(read({ reply: "Removed.", cart: [{ item: 2, quantity: 0 }] })?.items).toEqual([{ product_id: "p2", quantity: 0 }]);
  });

  it("ignores items that do not exist", () => {
    expect(read({ reply: "Ok", cart: [{ item: 9, quantity: 1 }, { item: 0, quantity: 1 }, { item: 1, quantity: -3 }, { item: 1.5, quantity: 1 }] })?.items).toEqual([]);
  });

  it.each([
    [{ item: 2, quantity: 1 }, "Tea is sold out."],
    [{ item: 3, quantity: 1 }, "Which one of Kurta would you like: M, Red?"],
    [{ item: 3, choice: "b", quantity: 1 }, "Kurta (L) is sold out."],
    [{ item: 3, choice: "a", quantity: 3 }, "Only 2 left of Kurta (M, Red)."],
    [{ item: 1, quantity: 51 }, "For that many of Chicken momo, please contact us directly."],
  ])("says the truth when %j cannot go in the cart", (line, reply) => {
    expect(read({ reply: "Added to your cart!", cart: [line] })).toEqual({ reply, items: [] });
  });

  it("refuses invented prices, totals and discounts", () => {
    const cart = [{ product_id: "p1", quantity: 2 }];
    for (const ok of ["Momo is Rs. 180.", "Rs.1,500, before Rs 2000", "That is Rs. 360.", "मोमो रु. १८०", "180 rupees"]) expect(pricesAreReal(ok, items, cart), ok).toBe(true);
    for (const bad of ["For you Rs. 1!", "Rs100 only", "मोमो रु. १०", "just 50 rupees", "50% off today", "२० प्रतिशत छुट"]) expect(pricesAreReal(bad, items, cart), bad).toBe(false);
    expect(read({ reply: "Okay, momo for Rs. 1.", cart: [{ item: 1, quantity: 1 }] })).toEqual({ reply: expect.stringMatching(/exact prices/), items: [] });
    expect(read({ reply: "हुन्छ, रु. १", cart: [] }, [], "ne")?.reply).toMatch(/ठ्याक्कै/);
  });

  it("drops links and unusable answers", () => {
    expect(read({ reply: "Pay at https://bad.example/x now", cart: [] })?.reply).toBe("Pay at  now");
    expect(readAnswer("not json", items, [], "en")).toBeNull();
    expect(read({ reply: "", cart: [] })).toBeNull();
  });

  it("believes the page's cart only for real items", () => {
    expect(cleanCart([{ product_id: "p1", quantity: 2 }, { product_id: "no", quantity: 1 }, { product_id: "p3", quantity: 1 }, { product_id: "p1", quantity: 999 }], items)).toEqual([{ product_id: "p1", quantity: 2 }]);
  });
});
