// Official business details (migration 0031): what eSewa, Khalti and the E-Commerce Act ask for.

export const ENTITY_TYPES = [
  { id: "sole", name: "Sole proprietor (private firm)" },
  { id: "partnership", name: "Partnership" },
  { id: "private_limited", name: "Private limited company" },
  { id: "public_limited", name: "Public limited company" },
  { id: "cooperative", name: "Cooperative" },
  { id: "ngo", name: "NGO or non-profit" },
  { id: "public_school", name: "Community or government school" },
  { id: "other", name: "Other" },
];
export const PROVINCES = ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"];

export const EMPTY_DETAILS = {
  legal_name: "", entity_type: "", registration_no: "", registered_with: "", pan_no: "", vat_registered: false, licence_no: "", listing_no: "",
  province: "", district: "", local_address: "", contact_name: "", contact_role: "", contact_phone: "", contact_email: "",
  complaint_name: "", complaint_phone: "", complaint_email: "", show_on_site: false,
};

const PHONE = /^[0-9+ -]{7,20}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** @returns {{ ok: true, data: typeof EMPTY_DETAILS } | { ok: false, error: string }} */
export function checkDetails(form) {
  const data = /** @type {any} */ ({});
  for (const [key, start] of Object.entries(EMPTY_DETAILS)) data[key] = typeof start === "boolean" ? Boolean(form[key]) : String(form[key] ?? "").trim();
  data.pan_no = data.pan_no.replace(/[\s-]/g, "");
  if (data.pan_no && !/^\d{9}$/.test(data.pan_no)) return { ok: false, error: "A PAN or VAT number has 9 digits." };
  if (data.vat_registered && !data.pan_no) return { ok: false, error: "Enter your VAT number, or untick VAT registered." };
  for (const key of ["contact_phone", "complaint_phone"]) if (data[key] && !PHONE.test(data[key])) return { ok: false, error: "Enter a valid phone number." };
  for (const key of ["contact_email", "complaint_email"]) if (data[key] && !EMAIL.test(data[key])) return { ok: false, error: "Enter a valid email address." };
  return { ok: true, data };
}

/** What is still missing for a payment company's application. */
export function missingForPayments(d) {
  return [
    [d.legal_name, "registered name"],
    [d.entity_type, "kind of business"],
    [d.registration_no, "registration number"],
    [d.pan_no, "PAN or VAT number"],
    [d.province && d.district && d.local_address, "full address"],
    [d.contact_name && d.contact_phone && d.contact_email, "contact person with phone and email"],
  ].filter(([have]) => !have).map(([, name]) => name);
}

/** What is still missing for the details an online seller shows. */
export function missingForSite(d) {
  return [
    [d.registration_no, "registration number"],
    [d.pan_no, "PAN or VAT number"],
    [d.province && d.district && d.local_address, "full address"],
    [d.complaint_phone || d.complaint_email, "complaint phone or email"],
  ].filter(([have]) => !have).map(([, name]) => name);
}

/** The lines in the website footer. @returns {string[]} */
export function footerLines(d) {
  if (!d) return [];
  const complaint = [d.complaint_name, d.complaint_phone, d.complaint_email].filter(Boolean).join(", ");
  return [
    [d.legal_name, d.address].filter(Boolean).join(", "),
    [
      d.registration_no && "Reg. no. " + d.registration_no + (d.registered_with ? " (" + d.registered_with + ")" : ""),
      d.pan_no && (d.vat_registered ? "VAT no. " : "PAN ") + d.pan_no,
      d.licence_no && "Licence no. " + d.licence_no,
      d.listing_no && "E-commerce listing no. " + d.listing_no,
    ].filter(Boolean).join(" · "),
    complaint && "Complaints: " + complaint,
  ].filter(Boolean);
}
