import { Fragment, Suspense, lazy, useEffect, useRef, useState } from "react";
import { Bot, Mail, MapPin, Menu, MessageCircle, Minus, Phone, Plus, Search, ShoppingBag, X } from "lucide-react";
import ProductOptions from "./ProductOptions.jsx";
import { cartKey, cartLine, productOptions } from "../../lib/clothing.js";
import CartCheckout from "./CartCheckout.jsx";
import { buttonLook, digits, EMAIL_RE, formatPrice, ink, safeImage, siteData, siteTheme, siteVars } from "./siteLook.js";
import Hero from "./SiteHero.jsx";
import { Cta, Enquiry, Faq, Notices, Services, Stats, Steps, Team, Testimonials } from "./IndustrySections.jsx";
import { industryInfo } from "../../templates/industries.js";
import { badgeLabel, inStock, onSale, productPhotos, salePercent, soldOutLabel } from "../../lib/products.js";
import SiteSearch from "./SiteSearch.jsx";
import { isMapUrl } from "../../templates/mapLink.js";

// Loaded when a visitor opens it, so websites stay as light as before.
const OrderBot = lazy(() => import("./OrderBot.jsx"));
import { footerLines } from "../../lib/businessDetails.js";
import { SOCIAL_SITES, isSocialUrl } from "../../templates/social.js";
import { HOME, pageList, pageOf, pageWithAnchor, sectionShows, visiblePages } from "../../templates/sitePages.js";

const FONTS = {
  modern: 'system-ui, "Segoe UI", Arial, sans-serif',
  classic: 'Georgia, "Times New Roman", serif',
  friendly: '"Trebuchet MS", "Segoe UI", ui-rounded, sans-serif',
};



// Brand marks are not in the icon set, so they are drawn here (simplified, single colour).
function SocialIcon({ kind, className = "w-5 h-5" }) {
  if (kind === "facebook")
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M14 8h3V4h-3c-2.8 0-4 1.7-4 4.3V11H7v4h3v9h4v-9h3l1-4h-4V8.6c0-.4.3-.6.6-.6z" />
      </svg>
    );
  if (kind === "instagram")
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M16 3c.3 2.4 1.9 4 4.5 4.2v3.6c-1.6.1-3.1-.4-4.5-1.3v6.3A6 6 0 1 1 10 9.9v3.7a2.4 2.4 0 1 0 2.4 2.3V3z" />
    </svg>
  );
}

// Only links that pass the same check as the schema are drawn.
function socialLinks(contact) {
  return Object.keys(SOCIAL_SITES)
    .filter((k) => isSocialUrl(k, contact[k]))
    .map((k) => ({ kind: k, url: contact[k], label: SOCIAL_SITES[k].label }));
}

function SocialRow({ contact, theme, size = "md" }) {
  const links = socialLinks(contact);
  if (!links.length) return null;
  const box = size === "sm" ? "h-9 w-9" : "h-11 w-11";
  return (
    <div className="flex justify-center gap-3">
      {links.map((l) => (
        <a
          key={l.kind}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          aria-label={l.label}
          title={l.label}
          style={{ color: ink(theme) }}
          className={box + " grid place-items-center rounded-full border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"}
        >
          <SocialIcon kind={l.kind} />
        </a>
      ))}
    </div>
  );
}


function About({ section, theme }) {
  const photo = safeImage(section.imageUrl);
  if (!photo) {
    return (
      <section id="about" className="px-6 py-16 bg-white">
        <div className="max-w-3xl mx-auto space-y-4">
          <h2 style={{ color: ink(theme) }} className="text-3xl font-bold">{section.heading}</h2>
          <p className="text-slate-700 leading-relaxed whitespace-pre-line">{section.body}</p>
        </div>
      </section>
    );
  }
  // With a photo: text and photo side by side on wide screens, photo first on phones.
  return (
    <section id="about" className="px-6 py-16 bg-white">
      <div className="max-w-5xl mx-auto grid items-center gap-8 @3xl:grid-cols-2">
        <img src={photo} alt="" loading="lazy" className="w-full aspect-[4/3] object-cover rounded-2xl shadow-lg" />
        <div className="space-y-4">
          <h2 style={{ color: ink(theme) }} className="text-3xl font-bold">{section.heading}</h2>
          <p className="text-slate-700 leading-relaxed whitespace-pre-line">{section.body}</p>
        </div>
      </div>
    </section>
  );
}

function Highlights({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section className="px-6 py-16 bg-white">
      <div className="max-w-5xl mx-auto space-y-8">
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
          {section.items.map((item, i) => (
            <div
              key={i}
              style={{ borderTopColor: theme.accentColor }}
              className="site-card bg-slate-50 rounded-xl p-6 border-t-4"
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
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold text-center">{section.heading}</h2>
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
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold text-center">{section.heading}</h2>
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
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid gap-4 @md:grid-cols-2">
          {section.items.map((item, i) => (
            <div key={i} className="site-card bg-white border rounded-xl p-5 flex justify-between gap-4">
              <div>
                <h3 className="font-semibold text-lg">{item.title}</h3>
                {item.description && <p className="text-sm text-slate-600 mt-1">{item.description}</p>}
              </div>
              {item.price && (
                <span style={{ color: ink(theme) }} className="font-bold whitespace-nowrap">{item.price}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Items grouped by category, in the owner's order: [{ key: "Drinks", items: [...] }]. Items without one have key "".
function categoryGroups(products) {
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
  return groups;
}

// Opens Google Maps at the exact place the owner saved. Checked again here, like every link on the website.
function Directions({ contact, className, children }) {
  if (!contact.mapUrl || !isMapUrl(contact.mapUrl)) return null;
  return (
    <a href={contact.mapUrl} target="_blank" rel="noopener noreferrer" className={className} aria-label="Get directions on Google Maps">
      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /> {children}
    </a>
  );
}

// Where a category starts in the plain item list, so a category tile can jump there.
const groupAnchor = (i) => "menu-group-" + i;

// One item: photos, brand, price with a crossed-out was-price, badges, and the Add button when ordering is on.
// A sold-out item stays on the page, greyed out, with no Add button.
function ProductCard({ p, theme, ordering, cart, onAdd, onRemove, soldOutText }) {
  const photos = productPhotos(p).map(safeImage).filter(Boolean);
  const [picked, setShown] = useState(0);
  const shown = picked < photos.length ? picked : 0; // the owner may remove photos while the preview is open
  const img = photos[shown] || "";
  const available = inStock(p);
  const sale = onSale(p.price, p.compare_at_price);
  const pct = salePercent(p.price, p.compare_at_price);
  const badge = badgeLabel(p.badge);
  const hasChips = sale || badge !== "" || !available;
  const chips = (
    <>
      {sale && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">{pct >= 1 ? pct + "% off" : "Sale"}</span>}
      {badge && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200">{badge}</span>}
      {!available && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-white">{soldOutText}</span>}
    </>
  );
  const look = buttonLook(theme);
  const choose = productOptions(p).length > 0; // sizes or colours: the Add button is under the choices
  const qty = cart[cartKey(p.id)] || 0;
  return (
    <div id={"item-" + p.id} className={"site-card site-product bg-white border rounded-2xl overflow-hidden flex flex-col transition" + (available ? " hover:-translate-y-0.5 hover:shadow-lg" : "")}>
      {img && (
        <div className="relative">
          <img src={img} alt={p.name} loading="lazy" className={"site-product-photo w-full h-40 object-cover" + (available ? "" : " opacity-60 grayscale")} />
          {hasChips && <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">{chips}</div>}
        </div>
      )}
      {photos.length > 1 && (
        <div className="flex gap-1.5 px-5 pt-3">
          {photos.map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => setShown(i)}
              aria-label={"Photo " + (i + 1) + " of " + p.name}
              aria-pressed={i === shown}
              style={i === shown ? { outline: "2px solid " + theme.primaryColor, outlineOffset: "1px" } : undefined}
              className={"h-10 w-10 overflow-hidden rounded-md border" + (i === shown ? "" : " opacity-70 hover:opacity-100")}
            >
              <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <div className={"site-product-body p-5 flex justify-between gap-4 flex-1" + (available ? "" : " text-slate-500")}>
        <div>
          {p.brand && <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{p.brand}</p>}
          <h4 className="font-semibold text-lg">{p.name}</h4>
          {!img && hasChips && <div className="mt-1.5 flex flex-wrap gap-1.5">{chips}</div>}
          {p.description && <p className="text-sm text-slate-600 mt-1">{p.description}</p>}
        </div>
        <div className="site-product-price flex flex-col items-end gap-1.5">
          <span style={available ? { color: ink(theme) } : undefined} className="font-bold whitespace-nowrap">
            {formatPrice(p.price)}
          </span>
          {sale && (
            <span className="text-sm text-slate-500 line-through whitespace-nowrap">
              <span className="sr-only">Was </span>{formatPrice(p.compare_at_price)}
            </span>
          )}
          {ordering && available && !choose &&
            (qty ? (
              <div className="flex items-center gap-1">
                <button onClick={() => onRemove(p.id)} className="grid h-10 w-10 place-items-center border rounded-full" aria-label="Remove one">
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-5 text-center text-sm">{qty}</span>
                <button onClick={() => onAdd(p.id)} className="grid h-10 w-10 place-items-center border rounded-full" aria-label="Add one">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button onClick={() => onAdd(p.id)} style={look.style} className={"text-sm min-h-11 px-5 " + look.className}>
                Add
              </button>
            ))}
        </div>
      </div>
      {available && choose && <ProductOptions p={p} theme={theme} ordering={ordering} cart={cart} onAdd={onAdd} onRemove={onRemove} />}
    </div>
  );
}

// The plain item list from the products table, drawn before the contact section when the website has no
// item-list (productGrid) section of its own.
function ProductMenu({ products, theme, ordering, cart, onAdd, onRemove, heading, soldOutText }) {
  return (
    <section id="menu" className="px-6 py-16 bg-slate-50">
      <div className="max-w-4xl mx-auto space-y-10">
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold text-center">{heading}</h2>
        {categoryGroups(products).map((g, gi) => (
          <div key={g.key} id={g.key ? groupAnchor(gi) : undefined} className="space-y-4 scroll-mt-24">
            {g.key && <h3 className="text-xl font-semibold">{g.key}</h3>}
            <div className="site-products grid gap-4 @md:grid-cols-2">
              {g.items.map((p) => (
                <ProductCard key={p.id} p={p} theme={theme} ordering={ordering} cart={cart}
                  onAdd={onAdd} onRemove={onRemove} soldOutText={soldOutText} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// The item list as a shop grid, with a search box and category buttons (each can be switched off).
function ProductGrid({ section, products, theme, ordering, cart, onAdd, onRemove, soldOutText, category, setCategory }) {
  const [query, setQuery] = useState("");
  const categories = categoryGroups(products).map((g) => g.key).filter(Boolean);
  const q = query.trim().toLowerCase();
  const picked = categories.includes(category) ? category : "";
  const shown = products.filter(
    (p) =>
      (!picked || p.category === picked) &&
      (!q || [p.name, p.brand, p.category, p.description].some((t) => String(t || "").toLowerCase().includes(q)))
  );
  const showFilters = section.filters && categories.length > 1;
  return (
    <section id="menu" className="px-6 py-16 bg-slate-50 scroll-mt-20">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="site-head text-center space-y-2">
          <h2 style={{ color: ink(theme) }} className="text-3xl font-bold">{section.heading}</h2>
          {section.intro && <p className="text-slate-600">{section.intro}</p>}
        </div>
        {section.search && (
          <label className="site-tools relative mx-auto block max-w-md">
            <span className="sr-only">Search {section.heading}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              maxLength={60}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full rounded-full border bg-white py-2.5 pl-9 pr-4 text-sm"
            />
          </label>
        )}
        {showFilters && (
          <div className="site-tools flex flex-wrap justify-center gap-2" role="group" aria-label="Categories">
            {["", ...categories].map((c) => (
              <button
                key={c || "all"}
                type="button"
                onClick={() => setCategory(c)}
                aria-pressed={picked === c}
                style={picked === c ? { backgroundColor: theme.primaryColor, borderColor: theme.primaryColor } : undefined}
                className={"min-h-9 rounded-full border px-4 py-1.5 text-sm" + (picked === c ? " text-white" : " bg-white text-slate-700 hover:bg-slate-100")}
              >
                {c || "All"}
              </button>
            ))}
          </div>
        )}
        {/* A category tile can pick a category even when the buttons are off: say so, and offer a way back. */}
        {picked && !showFilters && (
          <p className="text-center text-sm text-slate-600">
            Showing {picked}.{" "}
            <button type="button" className="underline" onClick={() => setCategory("")}>
              Show all
            </button>
          </p>
        )}
        {shown.length === 0 ? (
          <p className="text-center text-slate-600">
            Nothing matches your search.{" "}
            <button type="button" className="underline" onClick={() => { setQuery(""); setCategory(""); }}>
              Show everything
            </button>
          </p>
        ) : (
          <div className="site-products grid gap-4 @md:grid-cols-2 @4xl:grid-cols-3">
            {shown.map((p) => (
              <ProductCard key={p.id} p={p} theme={theme} ordering={ordering} cart={cart}
                onAdd={onAdd} onRemove={onRemove} soldOutText={soldOutText} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// One tile per category, with the first photo in it. With an item-list section a tile shows that category there;
// without one it jumps to the category in the plain list.
function CategoryTiles({ section, products, theme, hasGrid, onPick, link }) {
  const tiles = categoryGroups(products)
    .map((g, gi) => ({
      name: g.key,
      count: g.items.length,
      anchor: link(hasGrid ? "#menu" : "#" + groupAnchor(gi)),
      image: g.items.map((p) => safeImage(productPhotos(p)[0] || "")).find(Boolean) || "",
    }))
    .filter((t) => t.name)
    .slice(0, 12);
  if (tiles.length === 0) return null;
  return (
    <section className="px-6 py-14 bg-white">
      <div className="max-w-5xl mx-auto space-y-6">
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold text-center">{section.heading}</h2>
        <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @4xl:grid-cols-4">
          {tiles.map((t) => (
            <a
              key={t.name}
              href={t.anchor}
              onClick={() => hasGrid && onPick(t.name)}
              style={t.image ? undefined : { backgroundColor: theme.primaryColor }}
              className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border"
            >
              {t.image && (
                <img src={t.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              )}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 text-left text-white">
                <span className="block font-semibold">{t.name}</span>
                <span className="block text-xs opacity-90">{t.count} item{t.count > 1 ? "s" : ""}</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

// An offer band: heading, text, one button and an optional photo.
function PromoBanner({ section, theme }) {
  const img = safeImage(section.imageUrl);
  const btn = buttonLook(theme);
  return (
    <section className="px-6 py-12">
      <div
        style={{ background: "linear-gradient(135deg, " + theme.primaryColor + ", " + theme.primaryColor + "e6 60%, " + theme.accentColor + ")" }}
        className={"max-w-5xl mx-auto overflow-hidden rounded-3xl text-white shadow-xl grid" + (img ? " @2xl:grid-cols-2" : "")}
      >
        <div className={"space-y-3 self-center px-8 py-10" + (img ? "" : " text-center")}>
          <h2 className="text-3xl font-bold text-balance">{section.heading}</h2>
          {section.text && <p className="opacity-90">{section.text}</p>}
          {section.buttonText && (
            <a href={section.buttonLink} style={btn.style} className={"mt-3 inline-block px-7 py-3.5 " + btn.className}>
              {section.buttonText}
            </a>
          )}
        </div>
        {img && <img src={img} alt="" loading="lazy" className="h-56 w-full object-cover @2xl:h-full" />}
      </div>
    </section>
  );
}

function Contact({ section, theme, contact }) {
  return (
    <section id="contact" className="px-6 py-16 bg-white">
      <div className="max-w-3xl mx-auto space-y-4 text-center">
        <h2 style={{ color: ink(theme) }} className="text-3xl font-bold">{section.heading}</h2>
        {section.note && <p className="text-slate-700">{section.note}</p>}
        <div className="space-y-1 text-slate-800">
          {contact.address && <p>{contact.address}</p>}
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {contact.phone && (
            <a className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-slate-50" href={"tel:" + digits(contact.phone)}>
              <Phone className="w-4 h-4" /> {contact.phone}
            </a>
          )}
          {contact.email && EMAIL_RE.test(contact.email) && (
            <a className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-slate-50" href={"mailto:" + contact.email}>
              <Mail className="w-4 h-4" /> {contact.email}
            </a>
          )}
          <Directions contact={contact} className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-slate-50">Get directions</Directions>
        </div>
        <SocialRow contact={contact} theme={theme} />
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
  services: Services,
  steps: Steps,
  team: Team,
  testimonials: Testimonials,
  faq: Faq,
  stats: Stats,
  notices: Notices,
  cta: Cta,
  enquiry: Enquiry,
  promoBanner: PromoBanner,
  // productGrid and categoryTiles need the items and the cart, so SiteRenderer draws them itself.
};

// Header links, in page order, for the sections that have an anchor. At most six, so the bar stays tidy.
function navLinks(sections, info, hasProducts) {
  const out = [];
  const add = (href, label) => {
    if (!out.some((l) => l.href === href)) out.push({ href, label });
  };
  for (const s of sections) {
    if (s.type === "about") add("#about", "About");
    else if (s.type === "services" && s.items.length) add("#services", info.itemsNav);
    else if (s.type === "itemList") add("#menu", info.itemsNav);
    else if (s.type === "productGrid" && hasProducts) add("#menu", info.itemsNav);
    else if (s.type === "team" && s.members.length) add("#team", "Team");
    else if (s.type === "notices" && s.items.length) add("#notices", "Notices");
    else if (s.type === "gallery" && s.images.some((im) => safeImage(im.url))) add("#gallery", "Gallery");
    else if (s.type === "faq" && s.items.length) add("#faq", "FAQ");
    else if (s.type === "hours" && s.rows.length) add("#hours", "Hours");
    else if (s.type === "enquiry") add("#enquire", s.kind === "admission" ? "Admissions" : s.kind === "consultation" ? "Book" : "Enquire");
  }
  if (hasProducts) add("#menu", info.itemsNav);
  // The form is the main action for schools and consultancies, so it always gets a place.
  const form = out.find((l) => l.href === "#enquire");
  const rest = out.filter((l) => l !== form).slice(0, form ? 4 : 5);
  return [...rest, ...(form ? [form] : []), { href: "#contact", label: "Contact" }];
}

// IMPORTANT: pass in data that already passed validateSite().
// Pass onPlaceOrder to turn on the cart and checkout (public site only).
// Pass admission ({session, href}) when a school's online admissions are open: a bar above the header links to the form.
// Pass booking ({href}) when a salon takes online bookings: a bar above the header links to the booking page.
// Pass onAsk when the owner switched the chat bot on: it needs something to talk about, so items to
// order (onPlaceOrder) or an open booking page.
// Pass onEnquire to make the enquiry form send (public site only).
// Pages: with `basePath` ("/s/my-shop") links get real addresses. Pass `page`, `anchor` and `onPage(slug, anchor)` when
// the parent decides which page is open (public site, editor); without them the website keeps track of it itself (previews).
/** @param {{ page?: string, anchor?: string, onPage?: (slug: string, anchor: string) => void, basePath?: string, site: any, products?: any[], payments?: {cod: boolean, qr: boolean, methods: any[]}, onPlaceOrder?: Function, onAsk?: (messages: any[], cart: any[]) => Promise<any>, onEnquire?: Function, admission?: null | {session: string, href: string}, booking?: null | {href: string}, legal?: any, animated?: boolean }} props */
export default function SiteRenderer({ site, products = [], payments = undefined, onPlaceOrder, onAsk = undefined, onEnquire, admission = null, booking = null, legal = null, page = undefined, anchor = "", onPage = undefined, basePath = "" }) {
  const { brand, sections, contact } = site;
  const theme = siteTheme(site.theme);
  const info = industryInfo(site.industry);
  // Schools and consultancies take enquiries, not orders, so they never show a cart.
  const ordering = info.ordering && typeof onPlaceOrder === "function" && products.length > 0;
  const hasBot = Boolean(onAsk && (ordering || booking));
  const logo = safeImage(brand.logoUrl);

  const [cart, setCart] = useState({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [botOpen, setBotOpen] = useState(false);
  const [talk, setTalk] = useState(/** @type {{ role: string, text: string }[]} */ ([])); // kept while the chat is closed
  const [searches, setSearches] = useState(0); // counts picked search results: the item list then starts fresh
  const [category, setCategory] = useState(""); // picked in the item list or on a category tile
  const soldOutText = soldOutLabel(site.industry);

  // ---------- Pages ----------
  const root = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [own, setOwn] = useState({ page: HOME, anchor: "" });
  const [menuOpen, setMenuOpen] = useState(false);
  const asked = page ?? own.page;
  const current = pageList(site).some((p) => p.slug === asked) ? asked : HOME; // the owner may delete the page that is open
  const jump = page === undefined ? own.anchor : anchor;
  const manyPages = (site.pages || []).length > 0;
  const pages = visiblePages(site, products);
  /** Links to other pages that are drawn right now: address -> where it goes. @type {Map<string, {slug: string, anchor: string}>} */
  const targets = new Map();
  const pageHref = (slug, to = "") => {
    const href = (basePath || "#page") + (slug ? "/" + slug : basePath ? "" : "/") + to;
    targets.set(href, { slug, anchor: to });
    return href;
  };
  // "#contact" stays as it is when that section is on this page, and becomes a link to the right page when it is not.
  const link = (href) => {
    if (typeof href !== "string" || !href.startsWith("#")) return href;
    const slug = pageWithAnchor(site, href, current, products);
    if (slug === null || (slug === current && !href.startsWith("#page/"))) return href;
    return pageHref(slug, href.startsWith("#page/") ? "" : href);
  };
  // One listener for every link on the website. Opening a link in a new tab still works as usual.
  function followLink(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest("a") : null;
    const to = a && targets.get(a.getAttribute("href") || "");
    if (!to) return;
    e.preventDefault();
    setMenuOpen(false);
    if (onPage) onPage(to.slug, to.anchor);
    if (page === undefined) setOwn({ page: to.slug, anchor: to.anchor });
  }
  // A new page starts at its top, or at the section the link asked for.
  const drawn = useRef(current);
  useEffect(() => {
    const changed = drawn.current !== current;
    drawn.current = current;
    const box = root.current;
    if (!box) return;
    const spot = /^#[a-z0-9-]+$/i.test(jump) ? box.querySelector('[id="' + jump.slice(1) + '"]') : null;
    if (spot) {
      // Not `return spot.scrollIntoView()`: new browsers return a promise there, and an effect may only return a clean-up.
      spot.scrollIntoView?.({ block: "start" });
      return;
    }
    if (!changed) return;
    // In a preview the website sits in its own scrolling frame; only that frame moves, not the page around it.
    let frame = box.parentElement;
    while (frame && !/auto|scroll/.test(getComputedStyle(frame).overflowY)) frame = frame.parentElement;
    if (frame) frame.scrollTop = 0;
    else window.scrollTo?.(0, 0);
  }, [current, jump]);

  // Sold-out items never go in the cart. (The database refuses them too.) A key is an item, or an item in one size.
  function addOne(key) {
    const line = cartLine(products, key);
    if (!line) return;
    setCart((c) => ({ ...c, [key]: Math.min((c[key] || 0) + 1, line.max) }));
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

  // The chat bot names a new quantity for a line. The same rules as for the buttons: only what can be bought.
  function setLines(items) {
    setCart((c) => {
      const next = { ...c };
      for (const i of items) {
        const key = cartKey(i.product_id, i.variant_id);
        const line = cartLine(products, key);
        const qty = Math.min(Math.trunc(Number(i.quantity)) || 0, line?.max ?? 0);
        if (qty > 0) next[key] = qty;
        else delete next[key];
      }
      return next;
    });
  }

  const lines = Object.keys(cart).flatMap((key) => {
    const line = cartLine(products, key);
    return line ? [{ id: key, productId: line.product.id, optionId: line.option?.id, name: line.name, price: Number(line.product.price), qty: cart[key] }] : [];
  });
  const itemCount = lines.reduce((sum, l) => sum + l.qty, 0);
  const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0);

  const links = manyPages
    ? pages.map((p) => ({ href: pageHref(p.slug), label: p.title, active: p.slug === current }))
    : navLinks(sections, info, products.length > 0);
  // With an item-list section the items are drawn there (the first one only). Without one, before the contact section.
  const gridAt = sections.findIndex((s) => s.type === "productGrid");
  const firstContact = sections.findIndex((s) => s.type === "contact" && pageOf(s) === HOME);
  const menuAt = current !== HOME || gridAt !== -1 || products.length === 0 ? -1 : firstContact === -1 ? sections.length : firstContact;
  const firstShown = sections.find((s) => pageOf(s) === current && sectionShows(s, products));
  const shop = { products, theme, ordering, cart, onAdd: addOne, onRemove: removeOne, soldOutText };

  const menu = <ProductMenu {...shop} heading={info.itemsHeading} />;

  function drawSection(section, i) {
    if (section.type === "productGrid") {
      return i === gridAt && products.length > 0 ? (
        <ProductGrid key={searches} section={section} {...shop} category={category} setCategory={setCategory} />
      ) : null;
    }
    if (section.type === "categoryTiles") {
      return <CategoryTiles section={section} products={products} theme={theme} hasGrid={gridAt !== -1} onPick={setCategory} link={link} />;
    }
    const Component = SECTION_COMPONENTS[section.type];
    if (!Component) return null; // unknown section types are never drawn
    const ready = "buttonLink" in section ? { ...section, buttonLink: link(section.buttonLink) } : section;
    return <Component section={ready} theme={theme} contact={contact} brandName={brand.name} onEnquire={onEnquire} />;
  }

  const headerStyle = theme.headerStyle || "classic";
  const solid = headerStyle === "solid";
  const name = (
    <div className={"flex items-center gap-3" + (headerStyle === "centered" ? " @2xl:flex-col @2xl:gap-1 @2xl:text-center" : "")}>
      {logo && <img src={logo} alt={brand.name} className="h-10 w-10 rounded-md object-contain" />}
      <div>
        <p style={solid ? undefined : { color: ink(theme) }} className="site-name font-bold text-xl">{brand.name}</p>
        {brand.tagline && <p className={"text-xs " + (solid ? "opacity-85" : "text-slate-500")}>{brand.tagline}</p>}
      </div>
    </div>
  );

  return (
    <div
      ref={root}
      onClick={followLink}
      style={{ fontFamily: FONTS[theme.fontStyle], ...siteVars(theme) }}
      {...siteData(theme)}
      className="site light-zone text-slate-900"
    >
      {/* Everything inside this wrapper responds to the width of the frame it sits in. */}
      <div className="@container">
        {admission && (
          <a href={admission.href} style={{ backgroundColor: theme.primaryColor }}
            className="block px-6 py-2.5 text-center text-sm font-semibold text-white hover:underline underline-offset-2">
            Admissions are open{admission.session ? " for " + admission.session : ""}. Apply online →
          </a>
        )}
        {booking && (
          <a href={booking.href} style={{ backgroundColor: theme.primaryColor }}
            className="flex min-h-11 items-center justify-center px-6 py-2.5 text-center text-sm font-semibold text-white hover:underline underline-offset-2">
            Book a time online →
          </a>
        )}
        <header
          style={solid ? { backgroundColor: theme.primaryColor } : undefined}
          className={
            "sticky top-0 z-30 px-6 py-4 border-b flex flex-wrap items-center justify-between gap-x-4 gap-y-2 " +
            (solid ? "text-white" : "site-header bg-white/85 backdrop-blur-md") +
            (headerStyle === "centered" ? " @2xl:flex-col @2xl:justify-center" : "")
          }
        >
          {manyPages ? <a href={pageHref(HOME)}>{name}</a> : name}
          {manyPages && (
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen(!menuOpen)}
              className="grid h-11 w-11 place-items-center rounded-lg border @2xl:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          )}
          <div className={"order-last flex w-full items-center gap-2 @2xl:order-none " + (headerStyle === "centered" ? "@2xl:max-w-md" : "@2xl:w-auto @2xl:max-w-sm @2xl:flex-1")}>
            <SiteSearch
              site={site}
              products={products}
              link={link}
              onPick={(id) => {
                if (!id) return;
                setCategory("");
                setSearches((n) => n + 1);
              }}
              className="min-w-0 flex-1"
            />
            <Directions contact={contact} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium">Directions</Directions>
          </div>
          {/* One page: on phones only the form and Contact stay, so the business name is not squeezed.
              Several pages: on phones they open with the menu button. */}
          <nav
            aria-label="Main"
            className={"text-sm gap-x-5 " + (manyPages
              ? (menuOpen ? "flex w-full flex-col border-t pt-2 " : "hidden ") + "@2xl:flex @2xl:w-auto @2xl:flex-row @2xl:flex-wrap @2xl:border-0 @2xl:pt-0 " + (headerStyle === "centered" ? "@2xl:justify-center" : "@2xl:justify-end")
              : "flex flex-wrap justify-end gap-y-1")}
          >
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                aria-current={l.active ? "page" : undefined}
                className={
                  "min-h-11 items-center " +
                  (l.active ? "font-semibold underline underline-offset-8 decoration-2 " : "") +
                  (manyPages || l.href === "#enquire" || l.href === "#contact" || links.length <= 3 ? "inline-flex" : "hidden @2xl:inline-flex")
                }
              >
                {l.label}
              </a>
            ))}
          </nav>
        </header>

        <main className="site-body">
          {current !== HOME && firstShown?.type !== "hero" && (
            <div style={{ backgroundColor: theme.primaryColor }} className="px-6 py-10 text-center text-white @2xl:py-14">
              <h1 className="text-3xl font-bold tracking-tight text-balance @2xl:text-5xl">{pageList(site).find((p) => p.slug === current)?.title}</h1>
            </div>
          )}
          {sections.map((section, i) => (
            <Fragment key={i}>
              {i === menuAt && menu}
              {pageOf(section) === current && drawSection(section, i)}
            </Fragment>
          ))}
          {menuAt === sections.length && menu}
        </main>

        <footer className="px-6 py-8 pb-24 space-y-4 text-center text-sm text-slate-500 bg-slate-100">
          {manyPages && (
            <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5">
              {links.map((l) => <a key={l.href} href={l.href} className="inline-flex min-h-11 items-center hover:underline">{l.label}</a>)}
            </nav>
          )}
          {manyPages && (contact.address || contact.phone) && (
            <p>
              {contact.address}
              {contact.address && contact.phone && " · "}
              {contact.phone && <a href={"tel:" + digits(contact.phone)} className="underline">{contact.phone}</a>}
            </p>
          )}
          <Directions contact={contact} className="inline-flex min-h-11 items-center gap-1.5 underline">Get directions</Directions>
          <SocialRow contact={contact} theme={theme} size="sm" />
          {footerLines(legal).length > 0 && (
            <div className="mx-auto max-w-2xl space-y-1 break-words text-xs">{footerLines(legal).map((line) => <p key={line}>{line}</p>)}</div>
          )}
          <p>&copy; {new Date().getFullYear()} {brand.name}. Built with NIRMAAN.</p>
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

      {hasBot && !botOpen && !checkoutOpen && (
        <button type="button" onClick={() => setBotOpen(true)} style={{ backgroundColor: theme.primaryColor, color: theme.onPrimary || "#ffffff" }}
          className={"fixed left-5 z-40 inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-semibold shadow-lg " + (itemCount > 0 ? "bottom-24" : "bottom-5")}>
          <Bot className="h-5 w-5" aria-hidden="true" /> {ordering ? "Ask or order" : "Ask us"}
        </button>
      )}
      {hasBot && botOpen && (
        <Suspense fallback={null}>
          <OrderBot name={brand.name} theme={theme} lines={lines} total={total} whatsapp={digits(contact.whatsapp).replace("+", "")}
            canOrder={ordering} bookHref={booking?.href ?? ""} onAsk={onAsk} onItems={ordering ? setLines : () => {}} messages={talk} setMessages={setTalk}
            onClose={() => setBotOpen(false)} onCheckout={() => { setBotOpen(false); setCheckoutOpen(true); }} />
        </Suspense>
      )}

      {ordering && itemCount > 0 && !checkoutOpen && !botOpen && (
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
          payments={payments}
          onDone={() => setCart({})}
        />
      )}
    </div>
  );
}