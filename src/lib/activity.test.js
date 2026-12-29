import { describe, expect, it, vi } from "vitest";
vi.mock("./supabase.js", () => ({ supabase: {} }));
const { activityText } = await import("./activity.js");

describe("activityText", () => {
  it("names who did what", () => {
    expect(activityText({ action: "member_role", details: { from: "staff", to: "admin" }, actor: "Sita", subject: "Ram" })).toBe("Sita changed Ram from staff to admin");
    expect(activityText({ action: "payment_settings", details: { fields: ["qr_text", "payee_name"] }, actor: "Sita" })).toBe("Sita changed the payment settings: the payment QR, the name on the QR");
    expect(activityText({ action: "payment_settings", details: { first: true }, actor: "Sita" })).toBe("Sita set up the payment settings");
    expect(activityText({ action: "order_deleted", details: { order_no: 7, total: 125000 }, actor: "Sita" })).toBe("Sita deleted order #7 (Rs. 1,25,000)");
  });
  it("tells leaving from being removed, also when the account is gone", () => {
    expect(activityText({ action: "member_removed", actor: "Sita", subject: "Ram" })).toBe("Sita removed Ram from the team");
    expect(activityText({ action: "member_removed", actor: "Ram", subject: "Ram" })).toBe("Ram left the team");
    expect(activityText({ action: "member_removed" })).toBe("A team member left the team");
  });
  it("never breaks on an entry it does not know", () => {
    expect(activityText({ action: "new_kind", details: null })).toBe("Someone changed something");
  });
});
