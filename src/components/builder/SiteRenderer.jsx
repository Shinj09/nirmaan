import { Fragment, useState } from "react";
import { MessageCircle, Minus, Plus, ShoppingBag } from "lucide-react";
import CartCheckout from "./CartCheckout.jsx";

const FONTS = {
  modern: 'system-ui, "Segoe UI", Arial, sans-serif',
  classic: 'Georgia, "Times New Roman", serif',
  friendly: '"Trebuchet MS", "Segoe UI", ui-rounded, sans-serif',
};

// Keep only digits (and a leading +) so phone links cannot carry anything unexpected.
const digits = (s) => (s || "").replace(/[^0-9+]/g, "");

function formatPrice(p) {
  return "Rs. " + Number(p).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

// Only images stored in our own Supabase Storage are ever drawn.
const STORAGE_PREFIX = (import.meta.env.VITE_SUPABASE_URL || "") + "/storage/v1/object/public/";
function safeImage(url) {
  return typeof url === "string" && url.startsWith(STORAGE_PREFIX) ? url : "";
}

function Hero({ section, theme }) {
  const img = safeImage(section.imageUrl);
  return (
    <section
      style={{ backgroundColor: theme.primaryColor }}
      className="relative overflow-hidden text-white px-6 py-20 @2xl:py-28 text-center"
    >
      {img && (
        <>
          <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-black/55" />
        </>
      )}
      <div className="relative max-w-3xl mx-auto space-y-5">
        <h1 className="text-4xl @2xl:text-5xl font-bold">{section.heading}</h1>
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

function Highlights({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section className="px-6 py-16 bg-white">
      <div className="max-w-5xl mx-auto space-y-8">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
          {section.items.map((item, i) => (
            <div
              key={i}
              style={{ borderTopColor: theme.accentColor }}
              className="bg-slate-50 rounded-xl p-6 border-t-4"
            >
              <h3 className="font-semibold text-lg">{item.title}</h3>
              {item.text && <p className="text-sm text-slate-600 mt-2">{item.text}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Gallery({ section, theme }) {
  const images = section.images
    .map((im) => ({ ...im, src: safeImage(im.url) }))
    .filter((im) => im.src);
  if (!images.length) return null;
  return (
    <section id="gallery" className="px-6 py-16 bg-slate-50">
      <div className="max-w-5xl mx-auto space-y-8">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid grid-cols-2 @2xl:grid-cols-3 gap-3">
          {images.map((im, i) => (
            <figure key={i} className="space-y-1">
              <img
                src={im.src}
                alt={im.caption || section.heading}
                loading="lazy"
                className="w-full aspect-square object-cover rounded-xl"
              />
              {im.caption && <figcaption className="text-xs text-slate-600">{im.caption}</figcaption>}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Hours({ section, theme }) {
  if (!section.rows.length) return null;
  return (
    <section id="hours" className="px-6 py-16 bg-white">
      <div className="max-w-md mx-auto space-y-6">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="border rounded-xl divide-y">
          {section.rows.map((r, i) => (
            <div key={i} className="flex justify-between gap-4 px-5 py-3 text-sm">
              <span className="font-medium">{r.day}</span>
              <span className="text-slate-700">{r.time}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ItemList({ section, theme }) {
  return (
    <section id="menu" className="px-6 py-16 bg-slate-50">
      <div className="max-w-4xl mx-auto space-y-8">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid gap-4 @md:grid-cols-2">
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

// Menu built from the products table. Shows Add buttons when ordering is enabled.
function ProductMenu({ products, theme, ordering, cart, onAdd, onRemove }) {
  const groups = [];
  for (const p of products) {
    const key = p.category || "";
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, items: [] };
      groups.push(g);
    }
    g.items.push(p);
  }
  return (
    <section id="menu" className="px-6 py-16 bg-slate-50">
      <div className="max-w-4xl mx-auto space-y-10">
        <h2 style={{ color: theme.primaryColor }} className="text-3xl font-bold text-center">Our Menu</h2>
        {groups.map((g) => (
          <div key={g.key} className="space-y-4">
            {g.key && <h3 className="text-xl font-semibold">{g.key}</h3>}
            <div className="grid gap-4 @md:grid-cols-2">
              {g.items.map((p) => {
                const img = safeImage(p.image_url);
                return (
                  <div key={p.id} className="bg-white border rounded-xl overflow-hidden flex flex-col">
                    {img && <img src={img} alt={p.name} loading="lazy" className="w-full h-40 object-cover" />}
                    <div className="p-5 flex justify-between gap-4 flex-1">
                      <div>
                        <h4 className="font-semibold text-lg">{p.name}</h4>
                        {p.description && <p className="text-sm text-slate-600 mt-1">{p.description}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span style={{ color: theme.primaryColor }} className="font-bold whitespace-nowrap">
                          {formatPrice(p.price)}
                        </span>
                        {ordering &&
                          (cart[p.id] ? (
                            <div className="flex items-center gap-2">
                              <button onClick={() => onRemove(p.id)} className="border rounded-full p-1" aria-label="Remove one">
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-5 text-center text-sm">{cart[p.id]}</span>
                              <button onClick={() => onAdd(p.id)} className="border rounded-full p-1" aria-label="Add one">
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => onAdd(p.id)}
                              style={{ backgroundColor: theme.primaryColor }}
                              className="text-white text-sm rounded-full px-4 py-1"
                            >
                              Add
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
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
  highlights: Highlights,
  gallery: Gallery,
  hours: Hours,
  contact: Contact,
};

// IMPORTANT: pass in data that already passed validateSite().
// Pass onPlaceOrder to turn on the cart and checkout (public site only).
export default function SiteRenderer({ site, products = [], onPlaceOrder }) {
  const { brand, theme, sections, contact } = site;
  const ordering = typeof onPlaceOrder === "function" && products.length > 0;
  const logo = safeImage(brand.logoUrl);

  const [cart, setCart] = useState({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  function addOne(id) {
    setCart((c) => ({ ...c, [id]: Math.min((c[id] || 0) + 1, 50) }));
  }
  function removeOne(id) {
    setCart((c) => {
      const next = { ...c };
      const q = (next[id] || 0) - 1;
      if (q <= 0) delete next[id];
      else next[id] = q;
      return next;
    });
  }

  const lines = products
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({ id: p.id, name: p.name, price: Number(p.price), qty: cart[p.id] }));
  const itemCount = lines.reduce((sum, l) => sum + l.qty, 0);
  const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0);

  const hasMenu = products.length > 0 || sections.some((s) => s.type === "itemList");
  const hasGallery = sections.some((s) => s.type === "gallery" && s.images.some((im) => safeImage(im.url)));
  const hasHours = sections.some((s) => s.type === "hours" && s.rows.length > 0);
  const firstContact = sections.findIndex((s) => s.type === "contact");
  const menuAt = firstContact === -1 ? sections.length : firstContact;

  const menu = (
    <ProductMenu
      products={products}
      theme={theme}
      ordering={ordering}
      cart={cart}
      onAdd={addOne}
      onRemove={removeOne}
    />
  );

  return (
    <div style={{ fontFamily: FONTS[theme.fontStyle] }} className="text-slate-900">
      {/* Everything inside this wrapper responds to the width of the frame it sits in. */}
      <div className="@container">
        <header className="px-6 py-4 bg-white border-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {logo && <img src={logo} alt={brand.name} className="h-10 w-10 rounded-md object-contain" />}
            <div>
              <p style={{ color: theme.primaryColor }} className="font-bold text-xl">{brand.name}</p>
              {brand.tagline && <p className="text-xs text-slate-500">{brand.tagline}</p>}
            </div>
          </div>
          <nav className="text-sm flex flex-wrap justify-end gap-x-4 gap-y-1">
            <a href="#about">About</a>
            {hasMenu && <a href="#menu">Menu</a>}
            {hasGallery && <a href="#gallery">Gallery</a>}
            {hasHours && <a href="#hours">Hours</a>}
            <a href="#contact">Contact</a>
          </nav>
        </header>

        {sections.map((section, i) => {
          const Component = SECTION_COMPONENTS[section.type];
          if (!Component) return null; // unknown section types are never drawn
          return (
            <Fragment key={i}>
              {i === menuAt && products.length > 0 && menu}
              <Component section={section} theme={theme} contact={contact} />
            </Fragment>
          );
        })}
        {menuAt === sections.length && products.length > 0 && menu}

        <footer className="px-6 py-6 pb-24 text-center text-sm text-slate-500 bg-slate-100">
          &copy; {new Date().getFullYear()} {brand.name}. Built with NIRMAAN.
        </footer>
      </div>

      {contact.whatsapp && (
        <a
          href={"https://wa.me/" + digits(contact.whatsapp).replace("+", "")}
          style={{ backgroundColor: "#25D366" }}
          className={"fixed right-5 rounded-full p-4 text-white shadow-lg " + (itemCount > 0 ? "bottom-24" : "bottom-5")}
          aria-label="Chat on WhatsApp"
        >
          <MessageCircle className="w-6 h-6" />
        </a>
      )}

      {ordering && itemCount > 0 && !checkoutOpen && (
        <div className="fixed bottom-0 inset-x-0 p-3 z-40">
          <button
            onClick={() => setCheckoutOpen(true)}
            style={{ backgroundColor: theme.primaryColor }}
            className="max-w-md mx-auto w-full flex items-center justify-center gap-2 text-white rounded-full py-3 font-semibold shadow-lg"
          >
            <ShoppingBag className="w-5 h-5" />
            View cart &middot; {itemCount} item{itemCount > 1 ? "s" : ""} &middot; {formatPrice(total)}
          </button>
        </div>
      )}

      {ordering && checkoutOpen && (
        <CartCheckout
          lines={lines}
          total={total}
          theme={theme}
          whatsapp={contact.whatsapp}
          onChangeQty={(id, delta) => (delta > 0 ? addOne(id) : removeOne(id))}
          onClose={() => setCheckoutOpen(false)}
          onPlaceOrder={onPlaceOrder}
          onDone={() => setCart({})}
        />
      )}
    </div>
  );
}