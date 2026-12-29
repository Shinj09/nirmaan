import { useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Sparkles, Palette, Inbox, Users, KeyRound, Bot, QrCode, Smartphone, Check } from "lucide-react";
import { useAuth } from "../contexts/AuthContext.jsx";
import ChatDemo from "../components/marketing/ChatDemo.jsx";
import IndustryTabs from "../components/marketing/IndustryTabs.jsx";
import { DashMock, EnquiryMock, SchoolMock, SiteMock } from "../components/marketing/ProductMocks.jsx";
import { Reveal, Stagger, Item, HoverCard } from "../components/ui/motion.jsx";
import { LogoMark, LogoWords } from "../components/ui/Logo.jsx";

// Optional: your WhatsApp number, digits only with country code (for example 9779812345678).
// When set, a "Talk to us" button appears.
const WHATSAPP = "";

// Everything on this page must be true of the live app today. Work that is built but not live yet
// goes in ROADMAP as "Coming next", never in the lists above it.

const NAV = [
  ["#for-you", "For your business"],
  ["#how", "How it works"],
  ["#features", "Features"],
  ["#roadmap", "Roadmap"],
  ["#faq", "FAQ"],
];

const INDUSTRIES = [
  {
    id: "food",
    label: "Restaurants and shops",
    title: "Take orders without an app",
    text: "Your website shows your menu or products. Customers order from their phone with no account, and each order appears in your dashboard.",
    points: [
      "Menu or product list with prices, categories and up to 5 photos for each item",
      "Mark an item sold out: it stays on your website, greyed out, and cannot be ordered",
      "Clothing stores and boutiques: sizes and colours with counted pieces, so the last one is not sold twice",
      "Find my size: customers type their measurements and your own size chart suggests a size",
      "Was-prices shown crossed out, brand names, and New, Best seller or Limited badges",
      "Item search, category tiles and an offer banner you can add to your website",
      "Checkout with the shop's own payment accounts and QR codes, or on WhatsApp: an order counts only once your team marks it paid",
      "An orders page: confirm, then move each order from preparing to delivered",
      "A sound alert for new orders, which you turn on when you open the orders page",
      "Customers can also send their order to your WhatsApp",
    ],
    mock: <DashMock />,
  },
  {
    id: "school",
    label: "Schools and colleges",
    title: "Run the school day from one place",
    text: "Parents can apply on your website. Inside, teachers mark attendance and enter marks, the office keeps fee accounts, and each parent follows their own child.",
    points: [
      "Classes and students, with daily attendance",
      "Subjects, marks and printable report cards",
      "Teacher logins: teachers enter marks for the subjects they teach, and class teachers for their whole class",
      "Notices and a school calendar in Bikram Sambat dates",
      "An online admission form you open and close, and one-step enrolment of accepted children",
      "Fee bills for a whole class at once, payments you record, and printable receipts",
      "Fee reminders on the phones of parents who turn alerts on",
      "Chats: a staff room, a chat for each class's teachers, and a private chat between each parent and the school",
      "A parent portal: each parent sees only their own child's attendance, marks, fees, notices and calendar",
    ],
    mock: <SchoolMock />,
  },
  {
    id: "services",
    label: "Salons and hotels",
    title: "Show your services and rooms",
    text: "Put your treatments or rooms online with photos and prices, and let visitors message you. Salon customers can ask for a free time online, and you confirm it. Booking hotel rooms online is planned.",
    points: [
      "Services or rooms on your website, with photos and prices",
      "Salons: customers see your free times and ask for one; you confirm, move or decline it",
      "A WhatsApp button and an enquiry form",
      "One Enquiries page, with new requests in the alerts bell",
      "A staff list with daily attendance",
      "Separate logins for your team",
    ],
    mock: <EnquiryMock />,
  },
];

const STEPS = [
  { n: "1", title: "Tell us about your business", text: "Name, type, location and a few words about what you offer." },
  { n: "2", title: "AI writes the first version", text: "You get a full website to review, with your real phone number and address added for you." },
  { n: "3", title: "Edit, publish and share", text: "Add your menu, programmes or services and your photos, publish, and share the link on WhatsApp and Facebook." },
];

const FEATURES = [
  { icon: Sparkles, title: "AI writes your website", text: "Describe your business in a few words. The AI writes the headline, about text, colours and Google title in English or Nepali, and can read your menu or price list from pasted text or photos. You review everything before it goes live." },
  { icon: Palette, title: "Editor with drafts and history", text: "Change text, colours, photos, gallery, opening hours and the order of sections, with a live desktop, tablet and phone preview. Save a draft, share a private preview link, then publish. Your last 30 published versions of the website are kept, so you can go back to one. Menu items and prices change as soon as you save them." },
  { icon: Inbox, title: "Enquiries in one list", text: "Your website's form fits your business: admission enquiries for schools, general questions for everyone else. New ones show in the alerts bell." },
  { icon: Users, title: "People and attendance", text: "Keep a list of your staff and mark attendance each day. Schools also keep their students by class." },
  { icon: KeyRound, title: "Logins for your team", text: "Invite staff and teachers so each person has their own login." },
  { icon: Bot, title: "A helper in your dashboard", text: "Send a photo of a dish or product and the assistant adds it for you. Ask it about your items, today's orders, enquiries and attendance, and it opens the right page. It always asks before it saves." },
  { icon: QrCode, title: "WhatsApp and a QR poster", text: "A WhatsApp button on your website, and a printable QR code poster that opens it." },
  { icon: Smartphone, title: "Made for phones", text: "Your website and dashboard work on phones, and photos are resized automatically so pages stay light." },
];

const ROADMAP = [
  { tag: "Planned", title: "Hotel room booking", text: "Visitors ask for a free room for the nights they want." },
  { tag: "Planned", title: "Automatic online payments", text: "eSewa, Khalti and Fonepay payments that confirm themselves. Each needs approval from the payment provider first." },
  { tag: "Planned", title: "Customer chat assistant", text: "An AI that answers customer questions and takes orders, as in the sample above." },
  { tag: "Planned", title: "Nepali dashboard", text: "Switch the whole dashboard and checkout to Nepali." },
  { tag: "Planned", title: "Delivery partners", text: "Send orders to courier services." },
  { tag: "Planned", title: "Counter billing, stock and reports", text: "Billing at the counter, stock tracking and deeper sales reports." },
];

const FAQ = [
  { q: "Which businesses is NIRMAAN for?", a: "Schools, colleges, restaurants, cafes, hotels, shops, clothing stores, boutiques and beauty salons in Nepal. Your website and dashboard fit your type of business: a cafe gets a menu and orders, a school gets online admissions, classes, marks, fees and chats with parents." },
  { q: "Do I need technical skills?", a: "No. You answer a few questions, review the website the AI writes, and edit it with simple forms." },
  { q: "What does it cost?", a: "NIRMAAN is in early access and pricing has not been announced yet." },
  { q: "Can customers pay online?", a: "A shop can show its own eSewa, Khalti, bank account or payment QR at checkout. The customer pays the shop directly and sends the transaction number or a screenshot, and the shop checks its own account before confirming. Payments that confirm themselves are planned, and each provider has to approve us first. Schools record the fees they receive themselves." },
  { q: "Can parents see their child's results?", a: "Yes. The school makes a one-time code for each parent. The parent logs in, enters the code, and then sees that child's attendance, marks, report cards, fees, notices and the school calendar, and can chat privately with the school. They see nothing about other children." },
  { q: "Can I use Nepali?", a: "Yes for the text on your website: the AI can write it in Nepali, and you can edit it yourself. You can also chat with the AI builder and the dashboard assistant in Nepali. Built-in labels such as form fields, buttons and checkout, and the rest of the dashboard, are in English for now. School dates use Bikram Sambat." },
  { q: "Is my data safe?", a: "Each business's data is kept separate by database access rules, and we test this. See our privacy notice for what we collect and who can see it." },
  { q: "Is the AI always right?", a: "No. It writes a first draft from what you tell it. Always read it and fix mistakes before you publish, especially if it is in Nepali." },
];

function MainButton({ to, children }) {
  return (
    <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
      <Link to={to} className="block rounded-full bg-amber-500 px-7 py-3 font-semibold text-forest-950 shadow-md hover:bg-amber-400">
        {children}
      </Link>
    </motion.div>
  );
}

export default function Home() {
  const { user } = useAuth();

  useEffect(() => {
    document.title = "NIRMAAN | Websites and daily tools for businesses and schools in Nepal";
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      "content",
      "Describe your business and NIRMAAN writes your website. Take orders and enquiries, mark attendance, and for schools, run admissions, fees, marks and parent chats."
    );
  }, []);

  const wa = WHATSAPP.replace(/[^0-9]/g, "");
  const cta = user ? "/dashboard" : "/register";
  const ctaText = user ? "Open my dashboard" : "Get started";

  return (
    <div className="bg-cream text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-slate-900 focus:shadow-lg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-white/10 bg-forest-950/90 text-white backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="h-7 sm:h-8" />
            <LogoWords className="h-3.5 sm:h-4" />
          </Link>
          <nav aria-label="Homepage sections" className="hidden gap-6 text-sm text-slate-300 lg:flex">
            {NAV.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-white">{label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            {user ? (
              <Link to="/dashboard" className="rounded-full bg-amber-500 px-5 py-2 font-semibold text-forest-950 hover:bg-amber-400">Dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="font-medium text-slate-200 hover:text-white">Log in</Link>
                <Link to="/register" className="rounded-full bg-amber-500 px-5 py-2 font-semibold text-forest-950 hover:bg-amber-400">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        <section className="relative overflow-hidden bg-forest-950 px-5 pb-20 pt-14 text-white md:pb-28 md:pt-20">
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-amber-500/25 blur-3xl"
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-48 -left-32 h-96 w-96 rounded-full bg-forest-600/40 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 md:grid-cols-2">
            <Stagger className="space-y-6">
              <Item>
                <span className="inline-block rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-amber-300">
                  Early access · Made in Nepal
                </span>
              </Item>
              <Item>
                <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight md:text-5xl lg:text-6xl">
                  Your business online, <span className="text-amber-400">and run from one place.</span>
                </h1>
              </Item>
              <Item>
                <p className="max-w-xl text-lg text-slate-300">
                  Describe your business and NIRMAAN&apos;s AI writes your website. Then take orders and enquiries, mark
                  attendance and, for schools, run admissions and fees and share marks with parents.
                </p>
              </Item>
              <Item className="flex flex-wrap gap-3">
                <MainButton to={cta}>{ctaText}</MainButton>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                  <a href="#how" className="block rounded-full border border-white/20 bg-white/5 px-7 py-3 font-semibold text-white hover:bg-white/10">
                    See how it works
                  </a>
                </motion.div>
              </Item>
              <Item>
                <p className="text-sm text-slate-300">For schools, colleges, restaurants, hotels, shops, clothing stores, boutiques and beauty salons.</p>
              </Item>
            </Stagger>
            <div className="space-y-3">
              <SiteMock />
              <p className="text-center text-xs text-slate-300">Sample site layout</p>
            </div>
          </div>
        </section>

        <section id="for-you" className="scroll-mt-16 px-5 py-20">
          <div className="mx-auto max-w-6xl space-y-10">
            <Reveal className="space-y-2 text-center">
              <h2 className="text-3xl font-bold tracking-tight">Made for the way you work</h2>
              <p className="text-slate-600">Pick your type of business to see what you get today.</p>
            </Reveal>
            <IndustryTabs industries={INDUSTRIES} />
          </div>
        </section>

        <section id="how" className="scroll-mt-16 border-y border-sage-200 bg-white px-5 py-20">
          <div className="mx-auto max-w-6xl space-y-12">
            <Reveal className="space-y-2 text-center">
              <h2 className="text-3xl font-bold tracking-tight">From idea to live website in three steps</h2>
              <p className="text-slate-600">No developer, no design skills.</p>
            </Reveal>
            <Stagger onView className="grid gap-6 md:grid-cols-3">
              {STEPS.map((s) => (
                <Item key={s.n} className="space-y-3 rounded-3xl border border-sage-200 bg-cream p-7">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-forest-900 font-bold text-amber-400">{s.n}</span>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="text-sm text-slate-600">{s.text}</p>
                </Item>
              ))}
            </Stagger>
          </div>
        </section>

        <section id="features" className="scroll-mt-16 px-5 py-20">
          <div className="mx-auto max-w-6xl space-y-12">
            <Reveal className="space-y-2 text-center">
              <h2 className="text-3xl font-bold tracking-tight">Every business gets</h2>
              <p className="text-slate-600">Everything below works today.</p>
            </Reveal>
            <Stagger onView className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <Item key={f.title}>
                  <HoverCard className="h-full">
                    <div className="h-full space-y-3 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
                      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-forest-900 text-amber-400">
                        <f.icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="font-semibold">{f.title}</h3>
                      <p className="text-sm text-slate-600">{f.text}</p>
                    </div>
                  </HoverCard>
                </Item>
              ))}
            </Stagger>
          </div>
        </section>

        <section id="assistant" className="scroll-mt-16 bg-forest-950 px-5 py-20 text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2">
            <Reveal className="space-y-5">
              <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-black">Coming soon</span>
              <h2 className="text-3xl font-bold tracking-tight">An AI assistant that talks to your customers.</h2>
              <p className="text-slate-300">
                Customers ask questions in English or Nepali. The assistant answers from your menu and prices, and sends
                the order to your dashboard. The conversation on the right is a sample of how it will work. It is not a
                live chat yet.
              </p>
              <ul className="space-y-2 text-sm text-slate-200">
                {["Answers from your own menu and prices", "Understands English and Nepali", "Orders land in your orders page"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-amber-400" aria-hidden="true" /> {t}</li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.1}><ChatDemo /></Reveal>
          </div>
        </section>

        <section id="roadmap" className="scroll-mt-16 px-5 py-20">
          <div className="mx-auto max-w-6xl space-y-12">
            <Reveal className="space-y-2 text-center">
              <h2 className="text-3xl font-bold tracking-tight">What we are building next</h2>
              <p className="text-slate-600">Planned, not promised. The order may change as we learn from real businesses and schools.</p>
            </Reveal>
            <Stagger onView className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {ROADMAP.map((r) => (
                <Item key={r.title} className="space-y-2 rounded-3xl border border-dashed border-sage-300 bg-white p-6">
                  <span className={"text-xs font-semibold uppercase tracking-wide " + (r.tag === "Coming next" ? "text-amber-800" : "text-slate-500")}>
                    {r.tag}
                  </span>
                  <h3 className="font-semibold">{r.title}</h3>
                  <p className="text-sm text-slate-600">{r.text}</p>
                </Item>
              ))}
            </Stagger>
          </div>
        </section>

        <section id="faq" className="scroll-mt-16 border-y border-sage-200 bg-white px-5 py-20">
          <div className="mx-auto max-w-3xl space-y-8">
            <Reveal><h2 className="text-center text-3xl font-bold tracking-tight">Questions</h2></Reveal>
            <Stagger onView className="space-y-3">
              {FAQ.map((f) => (
                <Item key={f.q}>
                  <details className="group rounded-2xl border border-sage-200 bg-cream px-6 py-4">
                    <summary className="cursor-pointer list-none font-semibold">
                      <span className="flex items-center justify-between gap-4">
                        {f.q}
                        <span className="text-xl text-forest-700 transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                      </span>
                    </summary>
                    <p className="mt-3 text-sm text-slate-600">{f.a}</p>
                  </details>
                </Item>
              ))}
            </Stagger>
          </div>
        </section>

        <section className="relative overflow-hidden bg-forest-950 px-5 py-24 text-center text-white">
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-72 w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500/20 blur-3xl" />
          <Reveal className="relative mx-auto max-w-2xl space-y-5">
            <h2 className="text-3xl font-bold tracking-tight">Ready to put your business online?</h2>
            <p className="text-slate-300">Create your account, describe your business, and review your first website today.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <MainButton to={cta}>{ctaText}</MainButton>
              {wa && (
                <a href={"https://wa.me/" + wa} target="_blank" rel="noreferrer" className="rounded-full border border-white/20 bg-white/5 px-7 py-3 font-semibold text-white hover:bg-white/10">
                  Talk to us on WhatsApp
                </a>
              )}
            </div>
          </Reveal>
        </section>
      </main>

      {/* Bottom padding keeps the links clear of the floating "Ask NIRMAAN" button. */}
      <footer className="border-t border-white/10 bg-forest-950 px-5 pb-24 pt-8 text-sm text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>&copy; {new Date().getFullYear()} NIRMAAN</span>
          <div className="flex gap-4">
            <Link to="/install" className="underline hover:text-white">Install the app</Link>
            <Link to="/privacy" className="underline hover:text-white">Privacy notice</Link>
            <Link to="/login" className="underline hover:text-white">Log in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
