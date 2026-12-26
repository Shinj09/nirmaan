import { describe, expect, it } from "vitest";
import { addPairs, cartKey, cartLine, optionLine, optionPayload, optionsProblem, productOptions, readChart, sellsSizes, suggestSize } from "./clothing.js";

const kurta = { id: "p1", name: "Kurta", options: [
  { id: "v1", size: "M", colour: "Red", left: 2 }, { id: "v2", size: "L", colour: "Red", left: 5 }, { id: "v3", size: "S", colour: "Red", left: 0 }] };
const CHART = [{ size: "S", chest: 34, waist: 28 }, { size: "M", chest: 38, waist: 32 }, { size: "L", chest: 42, waist: 36 }];

describe("clothing", () => {
  it("is for shops, not menus, schools or salons", () => {
    expect(["clothing brand", "boutique", "retail shop"].every(sellsSizes)).toBe(true);
    expect(["restaurant", "school", "beauty salon", "hotel"].some(sellsSizes)).toBe(false);
  });

  it("understands a cart line, and never sells more than is left", () => {
    expect(cartLine([kurta], cartKey("p1", "v1"))).toMatchObject({ name: "Kurta (M, Red)", max: 2 });
    expect(cartLine([kurta], cartKey("p1", "v2"))?.max).toBe(50);
    expect(cartLine([kurta], cartKey("p1", "v3"))).toBeNull();
    expect(cartLine([kurta], "p1")).toBeNull();
    expect(cartLine([{ id: "p2", name: "Bag" }], "p2")).toMatchObject({ name: "Bag", max: 50 });
  });

  it("reads the owner's own table in order", () => {
    const rows = [{ id: "b", size: "L", colour: "", stock: 9, sort_order: 2 }, { id: "a", size: "M", colour: "", stock: 1, sort_order: 1 }];
    expect(productOptions({ product_variants: rows })).toEqual([{ id: "a", size: "M", colour: "", left: 1 }, { id: "b", size: "L", colour: "", left: 5 }]);
  });

  it("suggests the smallest size that fits every measurement", () => {
    expect(suggestSize(CHART, { chest: "36" })).toBe("M");
    expect(suggestSize(CHART, { chest: "36", waist: "35" })).toBe("L");
    expect(suggestSize(CHART, { chest: "38" })).toBe("M");
    expect(suggestSize(CHART, { chest: "50" })).toBe("");
    expect(suggestSize(CHART, { chest: "", hips: "40" })).toBeNull();
  });

  it("adds pairs once and reports mistakes in plain words", () => {
    const saved = optionLine({ id: "v1", size: "M", colour: "Red", stock: 3 });
    const lines = addPairs([saved], "m, L, L", "red, Blue");
    expect(lines.map((l) => l.size + l.colour)).toEqual(["MRed", "Lred", "mBlue", "LBlue"]);
    expect(optionsProblem(lines)).toMatch(/how many pieces/);
    expect(optionsProblem([saved, { ...saved, size: " m " }])).toMatch(/twice/);
    expect(optionPayload([{ ...saved, stock: "8" }])).toEqual([{ id: "v1", was: 3, size: "M", colour: "Red", stock: 8 }]);
  });

  it("checks a size chart", () => {
    expect(readChart([{ size: "M", chest: "38" }, { size: "", chest: "" }])).toEqual({ rows: [{ size: "M", chest: 38 }] });
    expect(readChart([{ size: "L", chest: "42" }, { size: "M", chest: "38" }]).error).toMatch(/smallest size/);
    expect(readChart([{ size: "M", chest: "38" }, { size: "L", waist: "36" }]).error).toMatch(/every size/);
    expect(readChart([{ size: "M", chest: "380" }]).error).toMatch(/inches/);
  });
});
