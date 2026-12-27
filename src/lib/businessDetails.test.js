import { expect, it } from "vitest";
import { EMPTY_DETAILS, checkDetails, footerLines, missingForPayments, missingForSite } from "./businessDetails.js";

it("checks the PAN, phone and email, and trims", () => {
  expect(checkDetails({ ...EMPTY_DETAILS, pan_no: "123 456 789", district: " Kaski " })).toMatchObject({ ok: true, data: { pan_no: "123456789", district: "Kaski" } });
  expect(checkDetails({ ...EMPTY_DETAILS, pan_no: "1234" }).ok).toBe(false);
  expect(checkDetails({ ...EMPTY_DETAILS, vat_registered: true }).ok).toBe(false);
  expect(checkDetails({ ...EMPTY_DETAILS, complaint_email: "not an email" }).ok).toBe(false);
  expect(checkDetails(EMPTY_DETAILS).ok).toBe(true);
});

it("sends only known fields", () => {
  const res = checkDetails({ ...EMPTY_DETAILS, business_id: "x", updated_at: "y" });
  expect(res.ok && Object.keys(res.data)).toEqual(Object.keys(EMPTY_DETAILS));
});

it("lists what is missing", () => {
  expect(missingForPayments(EMPTY_DETAILS)).toHaveLength(6);
  expect(missingForSite({ ...EMPTY_DETAILS, registration_no: "1", pan_no: "123456789", province: "Bagmati", district: "Lalitpur", local_address: "Patan 5", complaint_phone: "9800000001" })).toEqual([]);
});

it("writes only the footer lines that have something", () => {
  expect(footerLines(null)).toEqual([]);
  expect(footerLines({ legal_name: "Maya", address: "", pan_no: "123456789", vat_registered: true })).toEqual(["Maya", "VAT no. 123456789"]);
});
