import { hasModule, industryOf, switchableModules } from "./registry.js";

// The words owners see for each module. Kept away from registry.js, which must match the database.
/** @type {Record<string, { name: string, text: string, off?: string }>} */
export const MODULE_TEXT = {
  "core.website": { name: "Website", text: "Your own website, built with AI and edited by you" },
  "core.enquiries": { name: "Enquiries", text: "Messages that visitors send from your website" },
  "core.people": { name: "People", text: "Your staff, and students if you run a school" },
  "core.customers": { name: "Customers", text: "Everyone who ordered, booked or wrote, with your own notes" },
  "commerce.items": { name: "Items and prices", text: "What you sell or offer, with photos" },
  "commerce.orders": {
    name: "Online orders", text: "Customers order from your website and pay you directly, or agree on WhatsApp",
    off: "Your website still shows your items and prices, but nobody can order online.",
  },
  "commerce.sizes": {
    name: "Sizes, colours and stock", text: "Count the pieces of every size and colour",
    off: "Items have one price and an in-stock switch, without sizes.",
  },
  "commerce.bot": {
    name: "Chat bot", text: "An AI on your website answers from your own items and services, fills the cart and shows the booking button. You still confirm everything",
    off: "An AI could answer visitors for you, from your own items and services. It is off until you switch it on.",
  },
  "commerce.tables": {
    name: "Tables", text: "Write down what each table orders, then close it as paid or on credit. It is on the Orders page",
    off: "The Orders page has no tables. Counter sales are still under Record a sale.",
  },
  "service.bookings": {
    name: "Online booking", text: "Customers choose a service, a day and a free time",
    off: "The booking page closes, and visitors contact you instead.",
  },
  "school.classes": { name: "Classes and attendance", text: "Classes, students and daily attendance" },
  "school.marks": { name: "Marks and report cards", text: "Subjects, tests and printable report cards" },
  "school.notices": { name: "Notices and calendar", text: "Notices for classes and the school calendar" },
  "school.fees": { name: "Fees", text: "Fee bills, payments and receipts" },
  "school.admissions": {
    name: "Online admissions", text: "Parents apply for a class on your website",
    off: "The application form closes. Parents can still send an enquiry.",
  },
  "school.family": { name: "Parent portal", text: "Parents see attendance, marks and notices, and chat with teachers" },
  "school.photos": {
    name: "Fill in lists from photos",
    text: "AI copies a photographed student list, marks sheet, register or routine, and you check every line before it is saved. Google's AI service reads each photo. NIRMAAN does not keep it",
    off: "Take a photo of a student list, marks sheet, register or routine, and AI fills it in for you to check. It is off because these photos show children's names, and each one goes to Google's AI service to be read. NIRMAAN does not keep the photo. Switch it on only if your school agrees to this.",
  },
};

/** What a business always has, and what its owner may switch, with the state of each. */
export function moduleChoices(/** @type {import("./registry.js").BusinessLike} */ business) {
  const industry = industryOf(business);
  const switchable = switchableModules(industry);
  return {
    fixed: industry.modules.filter((id) => !switchable.includes(id)),
    switchable: switchable.map((id) => ({ id, on: hasModule(business, id) })),
  };
}
