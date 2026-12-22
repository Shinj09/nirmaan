import { describe, expect, it } from "vitest";
import { cleanAction } from "./assistantActions.js";
import { navGroupsFor } from "../components/app/nav.js";

// The paths in a person's real dashboard menu, as the assistant panel passes them.
const menu = (business_type, role) => new Set(navGroupsFor({ business_type }, role).flatMap((g) => g.items.map((i) => i.to)));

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

  it("opens school pages only where the person's own menu has them", () => {
    const schoolOwner = { ...owner, pages: menu("school", "owner") };
    const teacher = { ...staff, pages: menu("school", "staff") };
    const cafeOwner = { ...owner, pages: menu("cafe", "owner") };
    expect(cleanAction({ type: "open", page: "fees" }, schoolOwner)).toEqual({ type: "open", page: "fees", path: "/fees" });
    expect(cleanAction({ type: "open", page: "admissions" }, schoolOwner)).toEqual({ type: "open", page: "admissions", path: "/admissions" });
    expect(cleanAction({ type: "open", page: "notices" }, schoolOwner)).toEqual({ type: "open", page: "notices", path: "/notices" });
    expect(cleanAction({ type: "open", page: "orders" }, schoolOwner)).toBeNull(); // schools take no orders
    expect(cleanAction({ type: "open", page: "marks" }, teacher)).toEqual({ type: "open", page: "marks", path: "/marks" });
    expect(cleanAction({ type: "open", page: "messages" }, teacher)).toEqual({ type: "open", page: "messages", path: "/messages" });
    expect(cleanAction({ type: "open", page: "fees" }, teacher)).toBeNull(); // fees are for the owner and admins
    expect(cleanAction({ type: "open", page: "admissions" }, teacher)).toBeNull();
    expect(cleanAction({ type: "open", page: "fees" }, cafeOwner)).toBeNull(); // a cafe has no fees page
    expect(cleanAction({ type: "open", page: "calendar" }, cafeOwner)).toBeNull();
    expect(cleanAction({ type: "open", page: "orders" }, cafeOwner)).toEqual({ type: "open", page: "orders", path: "/orders" });
  });

  it("ignores unknown actions and pages", () => {
    expect(cleanAction({ type: "delete_all" }, owner)).toBeNull();
    expect(cleanAction({ type: "open", page: "https://evil.example" }, owner)).toBeNull();
  });
});
