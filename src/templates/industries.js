// What kind of business a website is for. It decides the main button ("Order", "Apply", "Book"),
// what the product list is called, whether a cart is shown, and which form visitors fill in.
// The business profile stores free text (business_type); industryFromType turns it into one of these.

export const INDUSTRY_IDS = ["food", "store", "school", "consultancy", "general"];

export const INDUSTRIES = {
  food: {
    label: "Restaurant or cafe",
    itemsHeading: "Our Menu",
    itemsNav: "Menu",
    teamHeading: "Our Team",
    ordering: true,
    enquiryKind: "enquiry",
    mainAction: "Order now",
  },
  store: {
    label: "Shop",
    itemsHeading: "Our Products",
    itemsNav: "Products",
    teamHeading: "Our Team",
    ordering: true,
    enquiryKind: "enquiry",
    mainAction: "Shop now",
  },
  school: {
    label: "School, college or coaching",
    itemsHeading: "Programmes and fees",
    itemsNav: "Programmes",
    teamHeading: "Our Teachers",
    ordering: false,
    enquiryKind: "admission",
    mainAction: "Apply for admission",
  },
  consultancy: {
    label: "Consultancy or professional service",
    itemsHeading: "Services and fees",
    itemsNav: "Services",
    teamHeading: "Our Experts",
    ordering: false,
    enquiryKind: "consultation",
    mainAction: "Book a free consultation",
  },
  general: {
    label: "Other business",
    itemsHeading: "What we offer",
    itemsNav: "Offers",
    teamHeading: "Our Team",
    ordering: true,
    enquiryKind: "enquiry",
    mainAction: "Contact us",
  },
};

// The choices shown in the business profile. Kept as plain words because older businesses
// already store these exact strings.
export const BUSINESS_TYPES = [
  "restaurant", "cafe", "hotel", "travel agency", "retail shop", "ecommerce",
  "clothing brand", "boutique", "beauty salon", "school", "college", "coaching / tuition",
  "education consultancy", "consultancy", "professional services", "real estate",
  "portfolio", "education", "other",
];

// The types offered to new businesses for now (founder's focus, December 2026).
// The full list above stays, so every existing business keeps working.
export const FOCUS_TYPES = [
  { value: "restaurant", label: "Restaurant or cafe" },
  { value: "hotel", label: "Hotel" },
  { value: "retail shop", label: "Shop" },
  { value: "clothing brand", label: "Clothing store" },
  { value: "boutique", label: "Boutique" },
  { value: "beauty salon", label: "Beauty salon" },
  { value: "school", label: "School" },
  { value: "college", label: "College" },
];

/** The choices for a business profile. A business with an older type keeps its own type in the list. */
export function typeChoices(current = "") {
  if (!current || FOCUS_TYPES.some((t) => t.value === current)) return FOCUS_TYPES;
  return [...FOCUS_TYPES, { value: current, label: current[0].toUpperCase() + current.slice(1) }];
}

/** @type {[string, RegExp][]} */
const MATCH = [
  ["school", /school|college|academy|campus|coaching|tuition|institute|education(?!.*consult)|montessori|kindergarten/],
  ["consultancy", /consult|professional|agency|legal|law|account|tax|audit|real estate|clinic|advis/],
  ["food", /restaurant|cafe|café|bakery|food|momo|kitchen|hotel|bar\b|catering/],
  ["store", /shop|store|retail|ecommerce|e-commerce|clothing|fashion|boutique|beauty|salon|cosmetic|pharmacy|mart/],
];

export function industryFromType(type) {
  const t = String(type || "").toLowerCase();
  for (const [id, re] of MATCH) if (re.test(t)) return id;
  return "general";
}

export function industryInfo(id) {
  return INDUSTRIES[id] || INDUSTRIES.general;
}

// The form's purpose decides its wording; the database accepts exactly these.
export const ENQUIRY_KINDS = ["enquiry", "admission", "consultation"];

export const ENQUIRY_TEXT = {
  enquiry: { button: "Send enquiry", subject: "What is it about?", done: "Thank you! We will contact you soon." },
  admission: { button: "Send admission enquiry", subject: "Class or programme", done: "Thank you! Our admissions team will call you soon." },
  consultation: { button: "Request my consultation", subject: "Which service?", done: "Thank you! We will call you to confirm a time." },
};

// The words used when an owner adds items, so a cosmetics shop never sees "Chicken Momo".
// Picked from the business type the owner chose; anything unknown gets neutral examples.
/** @type {[RegExp, { heading: string, noun: string, name: string, price: string, category: string, description: string }][]} */
const ITEM_WORDS = [
  [/beauty|salon|cosmetic|skin|spa|parlou?r|makeup|nail/, { heading: "Products and services", noun: "product or service", name: "Vitamin C serum, or Bridal makeup", price: "1,850", category: "Skincare, Makeup, Hair", description: "Size, skin type or how long the service takes (optional)" }],
  [/coaching|tuition|class|institute/, { heading: "Courses", noun: "course", name: "SEE Maths preparation", price: "4,500 per month", category: "Grade 10, Bridge course", description: "Days, timing and who teaches it (optional)" }],
  [/school|college|academy|campus|montessori|kindergarten|education(?!.*consult)/, { heading: "Programmes and fees", noun: "programme", name: "Grade 1 to 5, or +2 Science", price: "Monthly fee, e.g. 6,500", category: "Primary, Secondary, +2", description: "What is included: books, transport, lunch (optional)" }],
  [/clothing|fashion|boutique/, { heading: "Products", noun: "product", name: "Cotton kurta set", price: "2,400", category: "Women, Men, Kids", description: "Fabric, fit and how to wash it (optional)" }],
  [/travel|tour|trek/, { heading: "Packages", noun: "package", name: "Pokhara 3 days 2 nights", price: "12,500 per person", category: "Domestic, International", description: "What is included (optional)" }],
  [/consult|professional|legal|law|account|tax|audit|advis/, { heading: "Services and fees", noun: "service", name: "Visa file preparation", price: "15,000", category: "Study abroad, Tax", description: "What the client gets (optional)" }],
  [/real estate|property/, { heading: "Listings", noun: "listing", name: "2 BHK flat, Baneshwor", price: "35,000 per month", category: "Rent, Sale", description: "Size, floor and facilities (optional)" }],
  [/hotel|resort|homestay/, { heading: "Rooms and menu", noun: "room or dish", name: "Deluxe double room", price: "4,500 per night", category: "Rooms, Food", description: "Bed, view, breakfast (optional)" }],
  [/restaurant|cafe|café|bakery|food|momo|kitchen|bar\b|catering/, { heading: "Menu", noun: "item", name: "Chicken Momo", price: "180", category: "Snacks, Drinks", description: "Short description (optional)" }],
  [/pharmacy|medical/, { heading: "Products", noun: "product", name: "Digital thermometer", price: "650", category: "Devices, Baby care", description: "Brand and size (optional)" }],
  [/shop|store|retail|ecommerce|e-commerce|mart/, { heading: "Products", noun: "product", name: "Steel water bottle 1L", price: "950", category: "Kitchen, Home", description: "Size, colour or brand (optional)" }],
];
const NEUTRAL_WORDS = { heading: "What we offer", noun: "item", name: "What you sell or offer", price: "1,000", category: "Group, e.g. Popular", description: "Short description (optional)" };

export function itemWords(type) {
  const t = String(type || "").toLowerCase();
  for (const [re, words] of ITEM_WORDS) if (re.test(t)) return words;
  return NEUTRAL_WORDS;
}
