import { describe, expect, it } from "vitest";
import {
  addDays, bookingError, checkBooking, checkService, clock, dayBounds, duration, hoursProblem, isSalon, nepalDay, nepalTime,
  openDays, replyMessage, servicePrice, shortDay, suggestedHours, reminderMessage,
} from "./booking.js";

describe("reminder message", () => {
  const booking = { customer_name: "Sita", service_name: "Hair cut", starts_at: "2026-12-27T05:15:00Z" };
  it("says tomorrow, today or the date, in Nepal time", () => {
    expect(reminderMessage(booking, "Glow", "2026-12-26")).toBe("Namaste Sita, a reminder of your booking at Glow tomorrow, Sun 27 Dec, at 11:00 am: Hair cut. If you cannot come, please tell us. Thank you!");
    expect(reminderMessage(booking, "Glow", "2026-12-27")).toContain("today, Sun 27 Dec, at 11:00 am");
    expect(reminderMessage(booking, "Glow", "2026-12-20")).toContain("at Glow on Sun 27 Dec at 11:00 am");
  });
});

describe("booking helpers", () => {
  it("knows which businesses are salons", () => {
    expect(["beauty salon", "Spa", "Nail studio", "Barber"].every(isSalon)).toBe(true);
    expect(["coworking space", "cafe", "retail shop", null].some(isSalon)).toBe(false);
  });

  it("uses Nepal time whatever the phone's time zone", () => {
    expect(nepalDay("2026-12-26T18:20:00Z")).toBe("2026-12-27");
    expect(nepalTime("2026-12-26T18:20:00Z")).toBe("00:05");
    expect(new Date(dayBounds("2026-12-27").from).toISOString()).toBe("2026-12-26T18:15:00.000Z");
  });

  it("writes days, times, lengths and prices simply", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(shortDay("2026-12-26")).toBe("Sat 26 Dec");
    expect([clock("00:00"), clock("12:30"), clock("14:05")]).toEqual(["12:00 am", "12:30 pm", "2:05 pm"]);
    expect([duration(45), duration(60), duration(90)]).toEqual(["45 min", "1 hr", "1 hr 30 min"]);
    expect([servicePrice(null), servicePrice(0), servicePrice("1500")]).toEqual(["Ask for price", "Rs. 0", "Rs. 1,500"]);
  });

  it("offers only open days", () => {
    // 26 December 2026 is a Saturday.
    expect(openDays({ today: "2026-12-26", days_ahead: 4, open_weekdays: [0, 1, 2, 3], closed_days: ["2026-12-28"] }))
      .toEqual(["2026-12-27", "2026-12-29", "2026-12-30"]);
  });

  it("checks opening hours", () => {
    expect(hoursProblem(suggestedHours())).toBe("");
    expect(hoursProblem(Array(7).fill(null))).toMatch(/at least one day/);
    expect(hoursProblem([null, { open: "19:00", close: "10:00" }, null, null, null, null, null])).toMatch(/^Monday/);
  });

  it("checks services", () => {
    expect(checkService({ name: " Haircut ", minutes: "45", price: "1,500", description: "" })).toEqual({ row: { name: "Haircut", minutes: 45, price: 1500, description: "" } });
    expect(checkService({ name: "Bridal makeup", minutes: 120, price: "" })).toMatchObject({ row: { price: null } });
    for (const bad of [{ name: "", minutes: 30 }, { name: "x", minutes: 7 }, { name: "x", minutes: 500 }, { name: "x", minutes: 30, price: "cheap" }]) {
      expect(checkService(bad)).toHaveProperty("error");
    }
  });

  it("checks bookings, and lets the team skip a walk-in's phone", () => {
    const form = { service_id: "a", day: "2026-12-27", time: "10:00", name: "Fake Customer", phone: "" };
    expect(checkBooking(form)).toMatchObject({ ok: false, field: "phone" });
    expect(checkBooking(form, { phoneNeeded: false })).toMatchObject({ ok: true });
    expect(checkBooking({ ...form, time: "" })).toMatchObject({ ok: false, field: "time" });
  });

  it("writes the reply for each answer", () => {
    const b = { customer_name: "Fake Customer", service_name: "Haircut", starts_at: "2026-12-27T04:15:00Z", status: "confirmed" };
    expect(replyMessage(b, "Test Salon")).toBe("Namaste Fake Customer, your booking at Test Salon is confirmed: Haircut, Sun 27 Dec at 10:00 am. See you then!");
    expect(replyMessage({ ...b, status: "declined" }, "Test Salon")).toMatch(/sorry/);
  });

  it("explains database errors in plain words", () => {
    expect(bookingError({ code: "PGRST205" })).toMatch(/not set up/);
    expect(bookingError({ code: "23P01", message: "conflicting key value" })).toMatch(/already taken/);
    expect(bookingError({ code: "XX000", message: "secret detail" })).not.toMatch(/secret/);
  });
});
