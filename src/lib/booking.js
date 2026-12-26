// Salon booking: plain helpers for the public booking page and the salon's own pages. No database calls here.
// The database (migration 0024) checks everything again. All booking times are Nepal time.

const ZONE = "Asia/Kathmandu";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^[0-9+ -]{7,20}$/;

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The same rule as is_salon_type() in the database. */
export function isSalon(type) {
  return /beauty|salon|parlou?r|barber|makeup|\bspa\b|\bnails?\b/i.test(String(type ?? ""));
}

/** The public booking page's address for a salon. */
export const bookPath = (slug) => `/s/${encodeURIComponent(slug)}/book`;

export const BOOKING_STATUS = {
  new: { name: "Waiting for you", tone: "warn" },
  confirmed: { name: "Confirmed", tone: "good" },
  declined: { name: "Declined", tone: "bad" },
  cancelled: { name: "Cancelled", tone: "neutral" },
  done: { name: "Done", tone: "info" },
  no_show: { name: "Did not come", tone: "bad" },
};

/** The day in Nepal ("YYYY-MM-DD") at a moment, whatever the phone's own time zone. @param {Date | string} [at] */
export function nepalDay(at = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
}

/** The clock time in Nepal ("14:30") at a moment. */
export function nepalTime(at) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
}

/** "14:30" becomes "2:30 pm". */
export function clock(time) {
  const [h, m] = String(time).split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export function addDays(day, n) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 is Sunday, as in the opening hours list. */
export const weekdayOf = (day) => new Date(day + "T00:00:00Z").getUTCDay();

/** "Fri 26 Dec" */
export function shortDay(day) {
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}

/** The start and end of a Nepal day, for a database search. */
export const dayBounds = (day) => ({ from: `${day}T00:00:00+05:45`, to: `${addDays(day, 1)}T00:00:00+05:45` });

export function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && h + " hr", m && m + " min"].filter(Boolean).join(" ") || "0 min";
}

export const servicePrice = (price) =>
  price === null || price === undefined || price === "" ? "Ask for price" : "Rs. " + Number(price).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** The days a customer can choose: open weekdays, without the salon's closed days. */
export function openDays({ today, days_ahead, open_weekdays, closed_days }) {
  const closed = new Set(closed_days ?? []);
  return Array.from({ length: days_ahead + 1 }, (_, i) => addDays(today, i)).filter((d) => open_weekdays.includes(weekdayOf(d)) && !closed.has(d));
}

/** A first suggestion for the opening hours form; nothing is stored until the salon saves it. */
export const suggestedHours = () => WEEKDAYS.map(() => ({ open: "10:00", close: "19:00" }));

/** The first problem with the opening hours, or "". */
export function hoursProblem(hours) {
  if (hours.every((h) => h === null)) return "Open on at least one day.";
  const bad = hours.findIndex((h) => h && (!TIME.test(h.open) || !TIME.test(h.close) || h.open >= h.close));
  return bad < 0 ? "" : `${WEEKDAYS[bad]}: the closing time must be after the opening time.`;
}

/** Tidies a service form for saving. @returns {{ error: string } | { row: { name: string, minutes: number, price: number | null, description: string } }} */
export function checkService(form) {
  const name = String(form.name ?? "").trim();
  const minutes = Number(form.minutes);
  const priceText = String(form.price ?? "").replace(/,/g, "").trim();
  const price = priceText === "" ? null : Number(priceText);
  const description = String(form.description ?? "").trim();
  if (!name || name.length > 80) return { error: "Enter the service's name (up to 80 letters)." };
  if (!Number.isInteger(minutes) || minutes < 10 || minutes > 480 || minutes % 5) return { error: "The length must be 10 to 480 minutes, in steps of 5." };
  if (price !== null && (!Number.isFinite(price) || price < 0 || price > 10000000)) return { error: "Enter the price as a number, or leave it empty." };
  if (description.length > 200) return { error: "The description can have up to 200 letters." };
  return { row: { name, minutes, price, description } };
}

/**
 * Checks a booking form. The team may leave the phone empty for a walk-in customer.
 * @param {Record<string, string>} form
 * @returns {{ ok: true, value: Record<string, string> } | { ok: false, field: string, error: string }}
 */
export function checkBooking(form, { phoneNeeded = true } = {}) {
  const v = Object.fromEntries(["service_id", "person_id", "day", "time", "name", "phone", "note"].map((k) => [k, String(form[k] ?? "").trim()]));
  const fail = (field, error) => ({ ok: /** @type {const} */ (false), field, error });
  if (!v.service_id) return fail("service_id", "Please choose a service.");
  if (!DAY.test(v.day)) return fail("day", "Please choose a day.");
  if (!TIME.test(v.time)) return fail("time", "Please choose a time.");
  if (!v.name || v.name.length > 100) return fail("name", phoneNeeded ? "Please enter your name." : "Enter the customer's name.");
  if ((phoneNeeded || v.phone) && !PHONE.test(v.phone)) return fail("phone", "Please enter a phone number we can call, like 98XXXXXXXX.");
  if (v.note.length > 300) return fail("note", "The note can have up to 300 letters.");
  return { ok: true, value: v };
}

/** The message the salon can send on WhatsApp after it answers. The salon sees and sends it itself. */
export function replyMessage(booking, salon) {
  const when = `${shortDay(nepalDay(booking.starts_at))} at ${clock(nepalTime(booking.starts_at))}`;
  if (booking.status === "confirmed") return `Namaste ${booking.customer_name}, your booking at ${salon} is confirmed: ${booking.service_name}, ${when}. See you then!`;
  if (booking.status === "new") return `Namaste ${booking.customer_name}, this is ${salon} about your booking request: ${booking.service_name}, ${when}.`;
  return `Namaste ${booking.customer_name}, sorry, ${salon} cannot take your booking for ${booking.service_name}, ${when}. Would another time suit you?`;
}

/** The reminder the salon sends the day before (or on the day). */
export function reminderMessage(booking, salon, today = nepalDay()) {
  const day = nepalDay(booking.starts_at);
  const when = day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : "on";
  const date = when === "on" ? `on ${shortDay(day)}` : `${when}, ${shortDay(day)},`;
  return `Namaste ${booking.customer_name}, a reminder of your booking at ${salon} ${date} at ${clock(nepalTime(booking.starts_at))}: ${booking.service_name}. If you cannot come, please tell us. Thank you!`;
}

/** @param {{code?: string, message?: string} | null | undefined} error */
export function bookingError(error, fallback = "That did not work. Please try again.") {
  if (!error) return "";
  if (["PGRST202", "PGRST205", "42P01"].includes(error.code ?? "")) return "Booking is not set up on this server yet.";
  if (error.code === "42501") return /row-level security|permission denied/i.test(error.message ?? "") ? "Only the owner or an admin can do this." : error.message ?? fallback;
  if (error.code === "22023") return error.message ?? fallback;
  if (error.code === "23P01") return "That time is already taken. Choose another time or person.";
  return fallback;
}
