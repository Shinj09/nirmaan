import { describe, expect, it } from "vitest";
import { FOCUS_TYPES } from "../templates/industries.js";
import { suggestType, withoutContacts } from "./suggestType.js";
import { MODULES, INDUSTRY_LIST } from "./registry.js";
import { MODULE_TEXT, moduleChoices } from "./moduleText.js";

describe("the suggested business type", () => {
  it.each([
    ["Momo restaurant in Butwal", "restaurant"], ["a small momo shop", "restaurant"], ["हाम्रो होटल पोखरामा छ", "hotel"],
    ["We sell clothes for kids, a shop in Pokhara", "clothing brand"], ["boutique with kurtas and stitching", "boutique"],
    ["Ladies beauty parlour", "beauty salon"], ["Hair salon", "beauty salon"], ["Kirana pasal", "retail shop"], ["English boarding school", "school"], ["+2 college", "college"],
  ])("reads %s as %s", (text, type) => {
    expect(suggestType(text)).toEqual({ kind: "clear", type });
    expect(FOCUS_TYPES.map((t) => t.value)).toContain(type);
  });
  it.each(["Dental clinic", "Education consultancy", "Gym", "Tuition centre"])("says that %s is not ready", (text) => {
    expect(suggestType(text).kind).toBe("notReady");
  });
  it.each(["", "We help people", "Hotel with a restaurant", "restaurant and bar"])("does not guess for '%s'", (text) => {
    expect(suggestType(text).kind).toBe("unclear");
  });
  it("sends no phone number or email address to the AI", () => {
    expect(withoutContacts("Call 98-0000 0000 or a@b.test, we repair 2 bikes")).toBe("Call or we repair 2 bikes");
  });
});

describe("the words for modules", () => {
  it("exist for every module, and say what happens when one is off", () => {
    expect(Object.keys(MODULE_TEXT).sort()).toEqual(Object.keys(MODULES).sort());
    for (const id in MODULES) expect(Boolean(MODULE_TEXT[id].off)).toBe(MODULES[id].switchable);
  });
  it("show every module of an industry once", () => {
    for (const i of INDUSTRY_LIST) {
      const { fixed, switchable } = moduleChoices({ industry_id: i.id });
      expect([...fixed, ...switchable.map((s) => s.id)].sort()).toEqual([...i.modules, ...i.optional].sort());
    }
  });
});
