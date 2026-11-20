import { MessageCircle } from "lucide-react";

const FONTS = {
  modern: 'system-ui, "Segoe UI", Arial, sans-serif',
  classic: 'Georgia, "Times New Roman", serif',
  friendly: '"Trebuchet MS", "Segoe UI", ui-rounded, sans-serif',
};

// Keep only digits (and a leading +) so phone links cannot carry anything unexpected.
const digits = (s) => (s || "").replace(/[^0-9+]/g, "");

function Hero({ section, theme }) {
  return (
    <section style={{ backgroundColor: theme.primaryColor }} className="text-white px-6 py-20 text-center">
      <div className="max-w-3xl mx-auto space-y-5">
        <h1 className="text-4xl md:text-5xl font-bold">{section.heading}</h1>
        {section.subheading && <p className="text-lg opacity-90">{section.subheading}</p>}
        {section.buttonText && (
          <a
            href={section.buttonLink}
            style={{ backgroundColor: theme.accentColor }}
            className="inline-block rounded-full px-6 py-3 font-semibold text-black"
          >
            {section.buttonText}
          </a>
        )}
      </div>
    </section>
  );
}

function About({ section, theme }) {
  return (
    <section id="about" className="px-6 py-16 bg-white">
      <div className="max-w-3xl mx-auto space-y-4">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold">{section.heading}</h2>
        <p className="text-slate-700 leading-relaxed whitespace-pre-line">{section.body}</p>
      </div>
    </section>
  );
}

function ItemList({ section, theme }) {
  return (
    <section id="menu" className="px-6 py-16 bg-slate-50">
      <div className="max-w-4xl mx-auto space-y-8">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {section.items.map((item, i) => (
            <div key={i} className="bg-white border rounded-xl p-5 flex justify-between gap-4">
              <div>
                <h3 className="font-semibold text-lg">{item.title}</h3>
                {item.description && <p className="text-sm text-slate-600 mt-1">{item.description}</p>}
              </div>
              {item.price && (
                <span style={{ color: theme.primaryColor }} className="font-bold whitespace-nowrap">{item.price}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Contact({ section, theme, contact }) {
  return (
    <section id="contact" className="px-6 py-16 bg-white">
      <div className="max-w-3xl mx-auto space-y-4 text-center">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold">{section.heading}</h2>
        {section.note && <p className="text-slate-700">{section.note}</p>}
        <div className="space-y-1 text-slate-800">
          {contact.address && <p>{contact.address}</p>}
          {contact.phone && (
            <p><a className="underline" href={"tel:" + digits(contact.phone)}>{contact.phone}</a></p>
          )}
          {contact.email && contact.email.includes("@") && (
            <p><a className="underline" href={"mailto:" + contact.email}>{contact.email}</a></p>
          )}
        </div>
      </div>
    </section>
  );
}

const SECTION_COMPONENTS = {
  hero: Hero,
  about: About,
  itemList: ItemList,
  contact: Contact,
};

// IMPORTANT: pass in data that already passed validateSite().
export default function SiteRenderer({ site }) {
  const { brand, theme, sections, contact } = site;

  return (
    <div style={{ fontFamily: FONTS[theme.fontStyle] }} className="text-slate-900">
      <header className="px-6 py-4 bg-white border-b flex items-center justify-between">
        <div>
          <p style={{ color: theme.primaryColor }} className="font-bold text-xl">{brand.name}</p>
          {brand.tagline && <p className="text-xs text-slate-500">{brand.tagline}</p>}
        </div>
        <nav className="text-sm flex gap-4">
          <a href="#about">About</a>
          <a href="#menu">Menu</a>
          <a href="#contact">Contact</a>
        </nav>
      </header>

      {sections.map((section, i) => {
        const Component = SECTION_COMPONENTS[section.type];
        if (!Component) return null; // unknown section types are never drawn
        return <Component key={i} section={section} theme={theme} contact={contact} />;
      })}

      <footer className="px-6 py-6 text-center text-sm text-slate-500 bg-slate-100">
        &copy; {new Date().getFullYear()} {brand.name}. Built with NIRMAAN.
      </footer>

      {contact.whatsapp && (
        <a
          href={"https://wa.me/" + digits(contact.whatsapp).replace("+", "")}
          style={{ backgroundColor: "#25D366" }}
          className="fixed bottom-5 right-5 rounded-full p-4 text-white shadow-lg"
          aria-label="Chat on WhatsApp"
        >
          <MessageCircle className="w-6 h-6" />
        </a>
      )}
    </div>
  );
}