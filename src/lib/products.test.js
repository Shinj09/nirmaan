import { describe, expect, it } from "vitest";
import { BADGES, MAX_PHOTOS, badgeLabel, inStock, onSale, productPhotos, productSaveError, salePercent, soldOutLabel } from "./products.js";

describe("shop item helpers", () => {
  it("lists photos main first, each once, at most five", () => {
    expect(productPhotos({ image_url: "a", gallery: ["b", "a", "c"] })).toEqual(["a", "b", "c"]);
    expect(productPhotos({ image_url: null, gallery: ["b"] })).toEqual(["b"]);
    expect(productPhotos({ image_url: "a", gallery: ["b", "c", "d", "e", "f", "g"] })).toHaveLength(MAX_PHOTOS);
    // Rows from a server without the gallery column, or broken values, give no extra photos.
    expect(productPhotos({ image_url: "a" })).toEqual(["a"]);
    expect(productPhotos({ image_url: "", gallery: "not-a-list" })).toEqual([]);
    expect(productPhotos(null)).toEqual([]);
  });

  it("shows a sale only when the was-price is above the price", () => {
    expect(onSale(150, 200)).toBe(true);
    expect(onSale("150.00", "200.00")).toBe(true);
    expect(onSale(200, 200)).toBe(false);
    expect(onSale(250, 200)).toBe(false);
    expect(onSale(150, null)).toBe(false);
    expect(onSale(150, undefined)).toBe(false);
    expect(onSale(150, "")).toBe(false);
    expect(onSale(150, "abc")).toBe(false);
  });

  it("rounds the percent down, so the website never claims more than the truth", () => {
    expect(salePercent(150, 200)).toBe(25);
    expect(salePercent(99, 299)).toBe(66); // 66.9% off is shown as 66%
    expect(salePercent(199, 200)).toBe(0); // under 1%: "Sale" without a number
    expect(salePercent(200, 150)).toBe(0);
    expect(salePercent(0, 100)).toBe(100);
  });

  it("knows only the fixed badges", () => {
    expect(BADGES.map((b) => b.id)).toEqual(["", "new", "bestseller", "limited"]);
    expect(badgeLabel("bestseller")).toBe("Best seller");
    expect(badgeLabel("")).toBe("");
    expect(badgeLabel("free")).toBe("");
    expect(badgeLabel(undefined)).toBe("");
  });

  it("counts an item as in stock unless it is marked sold out", () => {
    expect(inStock({ in_stock: false })).toBe(false);
    expect(inStock({ in_stock: true })).toBe(true);
    expect(inStock({})).toBe(true); // older server: no in_stock value
    expect(inStock(null)).toBe(true);
  });

  it("names a sold-out item the way each kind of business says it", () => {
    expect(soldOutLabel("food")).toBe("Sold out");
    expect(soldOutLabel("store")).toBe("Sold out");
    expect(soldOutLabel("school")).toBe("Seats full");
    expect(soldOutLabel("consultancy")).toBe("Not available now");
  });

  it("explains database refusals in plain words", () => {
    const err = (message) => ({ message });
    expect(productSaveError(err('new row violates check constraint "products_badge_check"'))).toBe("Pick a badge from the list.");
    expect(productSaveError(err('violates check constraint "products_gallery_check"'))).toMatch(/at most 5 photos/);
    expect(productSaveError(err('violates check constraint "products_image_url_check"'))).toMatch(/add the photo again/);
    expect(productSaveError(err('violates check constraint "products_brand_check"'))).toMatch(/60 letters/);
    expect(productSaveError(err('violates check constraint "products_compare_at_price_check"'))).toMatch(/below zero/);
    // A server without migration 0023.
    expect(productSaveError(err("Could not find the 'in_stock' column of 'products' in the schema cache"))).toMatch(/not on the server yet/);
    expect(productSaveError(err('column products.gallery does not exist'))).toMatch(/not on the server yet/);
    expect(productSaveError(err("Something else"))).toBe("Something else");
    expect(productSaveError(null)).toBe("Could not save. Please try again.");
  });
});
