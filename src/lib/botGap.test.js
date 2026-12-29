import { expect, it, vi } from "vitest";

/** @type {Record<string, number>} */
let counts = {};
let error = /** @type {any} */ (null);
vi.mock("./supabase.js", () => ({
  supabase: { from: (/** @type {string} */ t) => ({ select: () => ({ eq: () => ({ eq: async () => ({ count: counts[t] ?? 0, error }) }) }) }) },
}));
const { botGap } = await import("./botGap.js");
const shop = { id: "b", industry_id: "shop", modules: { "commerce.bot": true } };
const salon = { id: "b", industry_id: "salon", modules: { "commerce.bot": true } };
const noOrders = (/** @type {any} */ b) => ({ ...b, modules: { ...b.modules, "commerce.orders": false } });

it.each([
  ["an unpublished website", shop, { products: 3 }, /not published/],
  ["a shop without items", shop, { websites: 1 }, /Add an item first/],
  ["a shop that is ready", shop, { websites: 1, products: 1 }, null],
  ["a shop without orders", noOrders(shop), { websites: 1, products: 1 }, /Switch on Online orders/],
  ["an empty salon", salon, { websites: 1, booking_settings: 1 }, /Add an item you sell, or open online booking/],
  ["a salon with booking open", salon, { websites: 1, booking_settings: 1, booking_services: 2 }, null],
  ["a salon that takes no orders and is closed", noOrders(salon), { websites: 1, products: 1, booking_services: 2 }, /Open online booking/],
])("checks %s", async (_name, business, have, says) => {
  counts = have;
  error = null;
  const gap = await botGap(business);
  if (says) expect(gap?.text).toMatch(says);
  else expect(gap).toBeNull();
});

it("says nothing when it cannot check", async () => {
  error = { message: "offline" };
  expect(await botGap(shop)).toBeNull();
});
