import { beforeEach, describe, expect, it } from "vitest";
import { businessAddress, businessFromAddress, pickMembership, rememberBusiness, savedBusiness } from "./workspace.js";

const shop = { role: "owner", businesses: { id: "shop" } };
const school = { role: "staff", businesses: { id: "school" } };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("which business is open", () => {
  it("opens the wanted one, with its own role", () => {
    expect(pickMembership([shop, school], ["school"])).toBe(school);
  });
  it("never opens a business they do not belong to", () => {
    expect(pickMembership([shop, school], ["someone-elses", "school"])).toBe(school);
    expect(pickMembership([shop, school], ["someone-elses"])).toBe(shop);
    expect(pickMembership([], ["shop"])).toBeNull();
  });
  it("remembers per tab, then per device, and per person", () => {
    rememberBusiness("me", "shop");
    sessionStorage.clear();
    expect(savedBusiness("me")).toBe("shop");
    sessionStorage.setItem("nirmaan.business", "me:school");
    expect(savedBusiness("me")).toBe("school");
    expect(savedBusiness("someone-else")).toBeNull();
  });
  it("puts the business in the address and takes it out again", () => {
    expect(businessAddress("shop")).toBe("/dashboard?b=shop");
    expect(businessAddress("shop", "/bookings?day=2026-12-30")).toBe("/bookings?day=2026-12-30&b=shop");
    expect(businessFromAddress("?day=2026-12-30&b=shop")).toEqual({ id: "shop", search: "?day=2026-12-30" });
    expect(businessFromAddress("")).toEqual({ id: null, search: "" });
  });
});
