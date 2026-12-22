import { describe, expect, it } from "vitest";
import { cleanAction } from "./assistantActions.js";

const products = [{ id: "11111111-1111-4111-8111-111111111111" }];
const owner = { role: "owner", products, hasPhoto: true };
const staff = { role: "staff", products, hasPhoto: true };

describe("assistant suggestions", () => {
  it("accepts a sensible new item and tidies it", () => {
    expect(cleanAction({ type: "add_item", name: "  Vitamin C  serum ", price: "Rs. 1,850", category: "Skincare", usePhoto: true }, owner)).toEqual({
      type: "add_item", name: "Vitamin C serum", price: 1850, category: "Skincare", description: "", usePhoto: true,
    });
  });

  it("never uses a photo that was not attached", () => {
    expect(cleanAction({ type: "add_item", name: "Tea", price: 50, usePhoto: true }, { ...owner, hasPhoto: false })).toMatchObject({ usePhoto: false });
  });

  it("refuses items without a real price", () => {
    expect(cleanAction({ type: "add_item", name: "Tea", price: "ask" }, owner)).toBeNull();
    expect(cleanAction({ type: "add_item", name: "Tea", price: -5 }, owner)).toBeNull();
  });

  it("changes only items of this business, and only known fields", () => {
    expect(cleanAction({ type: "edit_item", itemId: "someone-elses", changes: { price: 1 } }, owner)).toBeNull();
    expect(cleanAction({ type: "edit_item", itemId: products[0].id, changes: { available: false, business_id: "x", image_url: "javascript:x" } }, owner)).toEqual({
      type: "edit_item", itemId: products[0].id, changes: { in_stock: false },
    });
  });

  it("marks an item sold out or back in stock, and never hides it from the website", () => {
    expect(cleanAction({ type: "edit_item", itemId: products[0].id, changes: { available: true } }, owner)).toEqual({
      type: "edit_item", itemId: products[0].id, changes: { in_stock: true },
    });
    expect(cleanAction({ type: "edit_item", itemId: products[0].id, changes: { is_available: false } }, owner)).toBeNull();
    expect(cleanAction({ type: "edit_item", itemId: products[0].id, changes: { in_stock: false } }, owner)).toBeNull();
  });

  it("gives staff no changes, and only their own pages", () => {
    expect(cleanAction({ type: "add_item", name: "Tea", price: 50 }, staff)).toBeNull();
    expect(cleanAction({ type: "edit_item", itemId: products[0].id, changes: { price: 1 } }, staff)).toBeNull();
    expect(cleanAction({ type: "open", page: "editor" }, staff)).toBeNull();
    expect(cleanAction({ type: "open", page: "people" }, staff)).toBeNull();
    expect(cleanAction({ type: "open", page: "attendance" }, staff)).toEqual({ type: "open", page: "attendance", path: "/attendance" });
    expect(cleanAction({ type: "open", page: "orders" }, staff)).toEqual({ type: "open", page: "orders", path: "/orders" });
  });

  it("ignores unknown actions and pages", () => {
    expect(cleanAction({ type: "delete_all" }, owner)).toBeNull();
    expect(cleanAction({ type: "open", page: "https://evil.example" }, owner)).toBeNull();
  });
});
