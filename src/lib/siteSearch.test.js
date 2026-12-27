import { expect, it } from "vitest";
import { searchSite } from "./siteSearch.js";

const site = {
  contact: { address: "Pokhara", phone: "" },
  pages: [{ slug: "about", title: "About" }],
  sections: [
    { type: "hero", heading: "Welcome" },
    { type: "faq", heading: "Questions", items: [{ question: "Is there a school bus?", answer: "Yes, on three routes." }], page: "about" },
    { type: "gallery", heading: "Photos", images: [{ url: "https://x.example/secretbus.jpg", caption: "Library" }] },
    { type: "contact", heading: "Find us" },
  ],
};
const products = [{ id: "1", name: "Red scarf", description: "Goes with a kurta" }, { id: "2", name: "Kurta set", category: "Women" }];

it("puts a matching name before a mention", () => {
  expect(searchSite(site, products, "KURTA").items.map((p) => p.id)).toEqual(["2", "1"]);
  expect(searchSite(site, products, "kurta women").items.map((p) => p.id)).toEqual(["2"]);
});
it("finds text on any page and says which page", () => {
  expect(searchSite(site, [], "bus").places).toEqual([{ title: "Questions", page: "About", anchor: "#faq", text: "Is there a school bus?" }]);
  expect(searchSite(site, [], "pokhara").places[0].anchor).toBe("#contact");
});
it("does not search photo addresses, and is empty without words", () => {
  expect(searchSite(site, [], "secretbus").places).toEqual([]);
  expect(searchSite(site, products, "  ")).toEqual({ items: [], places: [] });
});
