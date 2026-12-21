import { ensureContrast } from "../utils/color.js";

// "Pro design" rules that plain code does better than AI: instant, free and always the same.
// polishSite() fixes things automatically. auditSite() gives the owner a checklist.

// Puts the middle sections in the order a design brief prefers. The banner stays first and
// "contact" stays last. Section types the brief does not mention keep their order, after the others.
export function applySectionOrder(sections, order) {
  if (!Array.isArray(order) || order.length === 0) return sections;
  const first = sections.length > 0 && sections[0].type === "hero" ? [sections[0]] : [];
  const rest = sections.slice(first.length);
  const contact = rest.filter((s) => s.type === "contact");
  const middle = rest.filter((s) => s.type !== "contact");
  const rank = (s) => {
    const i = order.indexOf(s.type);
    return i === -1 ? order.length : i;
  };
  const sorted = middle
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)
    .map((x) => x.s);
  return [...first, ...sorted, ...contact];
}

// Returns { site, notes }. notes lists in plain words what was changed.
export function polishSite(site, brief) {
  const next = structuredClone(site);
  const notes = [];

  // The banner draws WHITE text on the main colour, and BLACK text on the accent colour.
  const primary = ensureContrast(next.theme.primaryColor, "#ffffff", 4.5);
  if (primary !== next.theme.primaryColor) {
    next.theme.primaryColor = primary;
    notes.push("Darkened the main colour a little so the white text on it is easy to read.");
  }
  const accent = ensureContrast(next.theme.accentColor, "#000000", 4.5);
  if (accent !== next.theme.accentColor) {
    next.theme.accentColor = accent;
    notes.push("Lightened the button colour a little so the text on the buttons is easy to read.");
  }

  if (brief?.sectionOrder?.length) {
    const before = next.sections.map((s) => s.type).join();
    next.sections = applySectionOrder(next.sections, brief.sectionOrder);
    if (next.sections.map((s) => s.type).join() !== before) {
      notes.push("Arranged the sections in the order used by your inspiration.");
    }
  }
  return { site: next, notes };
}

const words = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length;

// Returns a list of { id, level, message }. level "fix" matters most, "tip" is a nice-to-have.
export function auditSite(site) {
  const issues = [];
  const add = (id, level, message) => issues.push({ id, level, message });
  const hero = site.sections.find((s) => s.type === "hero");
  const about = site.sections.find((s) => s.type === "about");

  if (!site.contact.phone && !site.contact.whatsapp && !site.contact.email) {
    add("no-contact", "fix", "Add a phone number or WhatsApp in Settings so customers can reach you.");
  }
  if (hero) {
    if (words(hero.heading) > 10) {
      add("long-headline", "tip", "Shorten the main headline to about 8 words. Long headlines wrap into many lines on phones.");
    }
    if (hero.buttonText && hero.buttonLink === "#contact" && !site.sections.some((s) => s.type === "contact")) {
      add("dead-button", "fix", "The main button points to a contact section that does not exist.");
    }
    if (hero.buttonText && hero.buttonLink === "#enquire" && !site.sections.some((s) => s.type === "enquiry")) {
      add("dead-form-button", "fix", "The main button points to an enquiry form that does not exist. Add an enquiry form in the editor.");
    }
    if (!hero.buttonText) add("no-cta", "tip", "Add a clear button to the banner, for example \"Call now\" or \"Order on WhatsApp\".");
    if (!hero.imageUrl) add("no-hero-photo", "tip", "Add a real banner photo in the editor. Real photos build trust faster than colours alone.");
  }
  if (about && about.body.length > 700) {
    add("long-about", "tip", "The About text is long. Customers skim on phones: keep it to 2 or 3 short paragraphs, or move facts into highlights.");
  }
  if (!site.seo.description || site.seo.description.length < 70) {
    add("short-seo", "tip", "Write a search description of 70 to 160 characters. It is what people read on Google before they click.");
  }
  if (!site.brand.logoUrl) add("no-logo", "tip", "Upload your logo in the editor so the site looks like your brand.");
  if (!site.sections.some((s) => s.type === "gallery")) {
    add("no-gallery", "tip", "Add a photo gallery in the editor. People like to see the place and the products before they visit.");
  }
  // Schools and consultancies are chosen on trust: real people and real words from families or clients.
  if (site.industry === "school" || site.industry === "consultancy") {
    const who = site.industry === "school" ? "parents or students" : "clients";
    if (!site.sections.some((s) => s.type === "testimonials" && s.items.length)) {
      add("no-reviews", "tip", "Add 2 or 3 real reviews from " + who + " in the editor. They build trust faster than anything you write yourself.");
    }
    if (!site.sections.some((s) => s.type === "team" && s.members.length)) {
      add("no-team", "tip", "Add your " + (site.industry === "school" ? "principal and teachers" : "experts") + " with photos. People want to know who they will deal with.");
    }
    if (!site.sections.some((s) => s.type === "faq" && s.items.length)) {
      add("no-faq", "tip", "Add the questions people ask you most often (fees, documents, timing). It saves you phone calls.");
    }
  }
  if (site.sections.length > 14) add("too-long", "tip", "The page has many sections. A shorter page is easier to use on a phone.");
  return issues;
}
