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
  "clothing brand", "beauty salon", "school", "college", "coaching / tuition",
  "education consultancy", "consultancy", "professional services", "real estate",
  "portfolio", "education", "other",
];

/** @type {[string, RegExp][]} */
const MATCH = [
  ["school", /school|college|academy|campus|coaching|tuition|institute|education(?!.*consult)|montessori|kindergarten/],
  ["consultancy", /consult|professional|agency|legal|law|account|tax|audit|real estate|clinic|advis/],
  ["food", /restaurant|cafe|café|bakery|food|momo|kitchen|hotel|bar\b|catering/],
  ["store", /shop|store|retail|ecommerce|e-commerce|clothing|fashion|beauty|salon|cosmetic|pharmacy|mart/],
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
