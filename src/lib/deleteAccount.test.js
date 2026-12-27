import { describe, expect, it } from "vitest";
import { phraseFor, phraseMatches, warnings, whatGoes } from "./deleteAccount.js";
import { passwordIsFresh } from "../../supabase/functions/_shared/fresh-login.ts";

const nobody = { owned: [], teams: [], children: 0, messages: 0 };
const shop = { name: " Momo House ", orders: 1, open_orders: 1, coming_bookings: 0, students: 0, team: 2 };
const token = (claims) => "h." + btoa(JSON.stringify(claims)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + ".s";

describe("deleting an account", () => {
  it("asks an owner for the business name and everyone else for DELETE", () => {
    expect(phraseFor({ ...nobody, owned: [shop] })).toBe("Momo House");
    expect(phraseFor(nobody)).toBe("DELETE");
    expect(phraseMatches(" momo  house ", "Momo House")).toBe(true);
    expect(phraseMatches("", "DELETE")).toBe(false);
  });
  it("says what goes and warns about unfinished orders and the team", () => {
    expect(whatGoes({ ...nobody, children: 1, messages: 3 })).toHaveLength(3);
    expect(warnings({ ...nobody, owned: [shop] })).toHaveLength(2);
    expect(warnings(nobody)).toEqual([]);
  });
});

describe("the password must be fresh", () => {
  it("accepts only a password login from the last five minutes", () => {
    expect(passwordIsFresh(token({ amr: [{ method: "password", timestamp: 1000 }] }), 1200)).toBe(true);
    expect(passwordIsFresh(token({ amr: [{ method: "password", timestamp: 1000 }] }), 1400)).toBe(false);
    expect(passwordIsFresh(token({ amr: [{ method: "otp", timestamp: 1200 }] }), 1200)).toBe(false);
    expect(passwordIsFresh(token({}), 1200)).toBe(false);
    expect(passwordIsFresh("nonsense", 1200)).toBe(false);
  });
});
