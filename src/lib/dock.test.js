import { describe, expect, it } from "vitest";
import { iconAt, nearness } from "./dock.js";

describe("the bottom bar under a held finger", () => {
  const bar = { left: 0, top: 740, width: 400 };
  it("grows the icon under the finger most, and its neighbours less on both sides", () => {
    const grown = [0, 1, 2, 3, 4].map((i) => nearness(2.5, i));
    expect(grown[2]).toBe(1);
    expect(grown[1]).toBeCloseTo(grown[3]);
    expect(grown[1]).toBeGreaterThan(0);
    expect(grown[1]).toBeLessThan(0.6);
    expect(grown[0]).toBe(0);
  });
  it("knows the icon, also past the ends and a little above the bar", () => {
    expect(iconAt(10, 760, bar, 5)).toBe(0);
    expect(iconAt(399, 700, bar, 5)).toBe(4);
    expect(iconAt(-20, 760, bar, 5)).toBe(0);
    expect(iconAt(900, 760, bar, 5)).toBe(4);
  });
  it("chooses nothing well above the bar", () => expect(iconAt(200, 500, bar, 5)).toBe(-1));
});
