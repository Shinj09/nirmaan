import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { navGroupsFor } from "../components/app/nav.js";
import { BUSINESS_TYPES } from "../templates/industries.js";
import { INDUSTRY_LIST, MODULES, hasModule, industryOf, industryOfType, switchableModules } from "./registry.js";

// Recorded from the app before the registry existed: which pages every known type had, for the owner and for staff.
// Added on purpose since then: Customers (0036), for the owner and admins of every business except schools.
const BEFORE = [
  { types: ["restaurant", "cafe", "hotel"], group: "food", salon: false, sizes: false, school: false, owner: "dashboard | orders payments enquiries sales attendance | menu people customers analytics | editor ai share | settings", staff: "dashboard | orders payments enquiries sales attendance | settings" },
  { types: ["travel agency", "education consultancy", "consultancy", "professional services", "real estate"], group: "consultancy", salon: false, sizes: false, school: false, owner: "dashboard | enquiries sales attendance | menu people customers analytics | editor ai share | settings", staff: "dashboard | enquiries sales attendance | settings" },
  { types: ["retail shop", "ecommerce", "clothing brand", "boutique"], group: "store", salon: false, sizes: true, school: false, owner: "dashboard | orders payments enquiries sales attendance | menu people customers analytics | editor ai share | settings", staff: "dashboard | orders payments enquiries sales attendance | settings" },
  { types: ["beauty salon"], group: "store", salon: true, sizes: false, school: false, owner: "dashboard | bookings orders payments enquiries sales attendance | menu people customers analytics | editor ai share | settings", staff: "dashboard | bookings orders payments enquiries sales attendance | settings" },
  { types: ["school", "college", "coaching / tuition", "education"], group: "school", salon: false, sizes: false, school: true, owner: "dashboard | enquiries attendance messages | menu people classes marks notices calendar fees analytics admissions | editor ai share | settings", staff: "dashboard | enquiries attendance messages | classes marks notices calendar | settings" },
  { types: ["portfolio", "other", "", null], group: "general", salon: false, sizes: false, school: false, owner: "dashboard | orders payments enquiries sales attendance | menu people customers analytics | editor ai share | settings", staff: "dashboard | orders payments enquiries sales attendance | settings" },
];

describe("industries and modules", () => {
  it.each(BEFORE)("keep everything as it was for $types", (was) => {
    for (const business_type of was.types) {
      const business = { business_type };
      const nav = (/** @type {string} */ role) => navGroupsFor(business, role).map((g) => g.items.map((i) => i.to.slice(1)).join(" ")).join(" | ");
      expect(industryOf(business).site).toBe(was.group);
      expect(hasModule(business, "service.bookings")).toBe(was.salon);
      expect(hasModule(business, "commerce.sizes")).toBe(was.sizes);
      expect(hasModule(business, "school.classes")).toBe(was.school);
      expect(nav("owner")).toBe(was.owner);
      expect(nav("staff")).toBe(was.staff);
    }
  });

  it("cover every type a business can have", () => {
    const recorded = BEFORE.flatMap((b) => b.types);
    expect(BUSINESS_TYPES.filter((t) => !recorded.includes(t))).toEqual([]);
  });

  it("are the same list in the database", () => {
    const dir = "supabase/migrations/";
    const newest = readdirSync(dir).sort().reverse().map((f) => readFileSync(dir + f, "utf8")).find((sql) => sql.includes("$registry$"));
    expect(JSON.parse(String(newest).split("$registry$")[1])).toEqual(JSON.parse(JSON.stringify({ modules: MODULES, industries: INDUSTRY_LIST })));
  });

  it("only use modules that exist, together with what they need", () => {
    for (const { id, modules } of INDUSTRY_LIST) {
      for (const m of modules) {
        expect(MODULES, `${id}: ${m}`).toHaveProperty([m]);
        expect(modules, `${id}: ${m} needs more`).toEqual(expect.arrayContaining(MODULES[m].needs));
      }
    }
  });

  it("believe the database before the words", () => {
    expect(industryOf({ industry_id: "salon", business_type: "restaurant" }).id).toBe("salon");
    expect(industryOf({ industry_id: "from-a-newer-app", business_type: "restaurant" }).id).toBe("restaurant");
    expect(industryOf(null).id).toBe("other");
  });

  it("recognise older free text by whole words", () => {
    expect(["Spa", "Nail studio", "Barber", "Beauty Salon"].map((t) => industryOfType(t).id)).toEqual(["salon", "salon", "salon", "salon"]);
    expect(["coworking space", "Café & Bar", "Education consultancy", "Montessori"].map((t) => industryOfType(t).id)).toEqual(["other", "restaurant", "services", "school"]);
  });

  it("follow the owner's switches, but only where the industry offers them", () => {
    const shop = { industry_id: "shop", modules: { "commerce.orders": false, "service.bookings": true } };
    expect(hasModule(shop, "commerce.orders")).toBe(false);
    expect(hasModule(shop, "commerce.sizes")).toBe(true);
    expect(hasModule(shop, "service.bookings")).toBe(false);
    expect(hasModule({ industry_id: "restaurant", modules: { "commerce.sizes": true } }, "commerce.sizes")).toBe(true);
    expect(switchableModules(industryOf({ industry_id: "school" }))).toEqual(["school.admissions", "school.photos"]);
    expect(navGroupsFor(shop, "owner").flatMap((g) => g.items.map((i) => i.to))).not.toContain("/orders");
  });

  it("refuse a misspelled module instead of quietly hiding a page", () => {
    expect(() => hasModule({ business_type: "school" }, "school.fee")).toThrow();
  });
});
