import { expect, it } from "vitest";
import { directionsTo, isMapUrl, normalizeMap } from "./mapLink.js";

it("accepts what Google Maps gives", () => {
  expect(normalizeMap("Maya Boutique https://maps.app.goo.gl/AbC123")).toBe("https://maps.app.goo.gl/AbC123");
  expect(normalizeMap("https://www.google.com/maps/place/Patan/@27.67,85.32,17z")).toContain("/maps/place/");
  expect(normalizeMap("27.7172, 85.3240")).toBe("https://www.google.com/maps/dir/?api=1&destination=27.717200,85.324000");
  expect(isMapUrl(directionsTo(27.7, 85.3))).toBe(true);
});

it("refuses every other place", () => {
  for (const bad of ["", "Patan", "https://evil.example/maps", "https://google.com.evil.example/maps/x", "https://www.google.com/search?q=x", "javascript:alert(1)", "https://user@www.google.com/maps", "https://goo.gl/other", "99, 200"]) {
    expect(normalizeMap(bad), bad).toBe("");
  }
});
