import { useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  Sparkles, ShoppingBag, MessageCircle, Smartphone, Languages,
  LayoutDashboard, ClipboardList, Palette, Check, BellRing,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext.jsx";
import ChatDemo from "../components/marketing/ChatDemo.jsx";
import { Reveal, Stagger, Item, HoverCard } from "../components/ui/motion.jsx";

// Optional: your WhatsApp number, digits only with country code (for example 9779812345678).
// When set, a "Talk to us" button appears.
const WHATSAPP = "";

const FEATURES = [
  { icon: Sparkles, title: "AI writes your website", text: "Describe your business in a few words. The AI writes the headline, about text, colours and Google title in English or Nepali. You review everything before it goes live." },
  { icon: Palette, title: "Easy editor with live preview", text: "Change text, colours, photos, gallery, opening hours and the order of sections, and watch a desktop and mobile preview update as you type." },
  { icon: ClipboardList, title: "Menu and products", text: "Add items with prices, categories and photos. Hide an item when it runs out." },
  { icon: ShoppingBag, title: "Cart and checkout", text: "Customers add items to a cart and order with cash on delivery. No account needed." },
  { icon: LayoutDashboard, title: "Orders dashboard", text: "See new orders, confirm them, and move each one from preparing to delivered." },
  { icon: MessageCircle, title: "WhatsApp built in", text: "A WhatsApp button on your site, and customers can send their order details straight to your WhatsApp." },
  { icon: Smartphone, title: "Made for phones", text: "Designed phone-first, with photos resized automatically so pages stay light." },
  { icon: Languages, title: "Nepali-friendly", text: "The AI can write your website text in Nepali. The dashboard itself is in English for now." },
];

const STEPS = [
  { n: "1", title: "Tell us about your business", text: "Name, type, location and a few words about what you offer." },
  { n: "2", title: "AI writes the first version", text: "You get a full website to review, with your real phone number and address added for you." },
  { n: "3", title: "Edit, publish and share", text: "Add your menu and photos, publish, and share the link on WhatsApp and Facebook." },
];

const ROADMAP = [
  { title: "Online payments", text: "eSewa, Khalti and Fonepay. Each needs approval from the payment provider first." },
  { title: "Customer chat assistant", text: "An AI that answers customer questions and takes orders, as in the sample above." },
  { title: "Nepali dashboard", text: "Switch the whole dashboard and checkout to Nepali." },
  { title: "Delivery partners", text: "Send orders to courier services." },
  { title: "Analytics", text: "Deeper sales reports and best sellers." },
  { title: "POS and inventory", text: "Billing at the counter and stock tracking." },
];

const FAQ = [
  { q: "Do I need technical skills?", a: "No. You answer a few questions, review the website the AI writes, and edit it with simple forms." },
  { q: "What does it cost?", a: "NIRMAAN is in early access and pricing has not been announced yet." },
  { q: "Can customers pay online?", a: "Not yet. Orders are cash on delivery today. Online payments are planned, and each provider has to approve us first." },
  { q: "Can I use Nepali?", a: "Yes for your website text. The AI can write it in Nepali, and you can edit it yourself. The dashboard is in English for now." },
  { q: "Is my customers' data safe?", a: "Each business's data is kept separate by database access rules, and we test this. See our privacy notice for what we collect and who can see it." },
  { q: "Is the AI always right?", a: "No. It writes a first draft from what you tell it. Always read it and fix mistakes before you publish, especially if it is in Nepali." },
];

function SiteMock() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <motion.div
        className="overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-2xl"
        aria-hidden="true"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="flex items-center gap-1.5 border-b bg-slate-50 px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-green-300" />
          <span className="ml-2 text-[10px] text-slate-400">your-business</span>
        </div>
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span className="text-sm font-bold text-amber-800">Sample Cafe</span>
          <span className="text-[10px] text-slate-500">About · Menu · Contact</span>
        </div>
        <div className="space-y-2 bg-forest-800 px-4 py-8 text-center text-white">
          <p className="text-lg font-bold">Fresh momo, every day</p>
          <p className="text-xs opacity-90">Find us in Ratnanagar</p>
          <span className="inline-block rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-black">Order on WhatsApp</span>
        </div>
        <div className="space-y-2 bg-slate-50 p-4">
          {[["Chicken Momo", "Rs. 180"], ["Masala Tea", "Rs. 50"]].map(([n, p]) => (
            <div key={n} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 text-sm">
              <span>{n}</span>
              <span className="font-bold text-amber-700">{p}</span>
            </div>
          ))}
          <div className="rounded-full bg-forest-900 py-2 text-center text-xs font-semibold text-white">View cart · 2 items · Rs. 230</div>
        </div>
      </motion.div>

      <motion.div
        className="absolute -left-4 -top-7 hidden items-center gap-3 rounded-2xl border border-sage-200 bg-white px-4 py-3 shadow-xl sm:flex md:-left-12"
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.9, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        aria-hidden="true"
      >
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-700"><BellRing className="h-5 w-5" /></span>
        <span>
          <span className="block text-xs font-semibold">New order #1042</span>
          <span className="block text-[11px] text-slate-500">2 items · Rs. 360 · COD</span>
        </span>
      </motion.div>

      <motion.span
        className="absolute -right-3 top-28 hidden rounded-full bg-green-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg sm:block md:-right-8"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.2, type: "spring", stiffness: 260, damping: 16 }}
        aria-hidden="true"
      >
        Published
      </motion.span>
    </div>
  );
}

function DashMock() {
  const bars = [30, 55, 40, 70, 62, 90, 75];
  return (
    <div className="overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-2xl" aria-hidden="true">
      <div className="flex">
        <div className="hidden w-40 shrink-0 bg-forest-900 p-4 text-sage-200 sm:block">
          <p className="mb-4 text-sm font-bold text-white">NIRMAAN</p>
          {["Overview", "Orders", "Menu", "Website editor", "AI writer"].map((t, i) => (
            <p key={t} className={"mb-1 rounded-lg px-3 py-1.5 text-xs " + (i === 0 ? "bg-amber-500 font-semibold text-forest-950" : "")}>{t}</p>
          ))}
        </div>
        <div className="flex-1 space-y-4 bg-cream p-5">
          <div className="grid grid-cols-3 gap-3">
            {[["Orders today", "24"], ["Waiting", "3"], ["Sales", "Rs. 8,950"]].map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-sage-200 bg-white p-3">
                <p className="text-[10px] text-slate-500">{l}</p>
                <p className="text-lg font-bold">{v}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-sage-200 bg-white p-4">
            <p className="mb-3 text-xs font-semibold">Orders, last 7 days</p>
            <div className="flex h-24 items-end gap-2">
              {bars.map((h, i) => (
                <motion.div
                  key={i}
                  className={"flex-1 rounded-t-lg " + (i === 5 ? "bg-amber-500" : "bg-sage-300")}
                  initial={{ height: 0 }}
                  whileInView={{ height: h + "%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();

  useEffect(() => {
    document.title = "NIRMAAN | AI-written websites and online ordering for Nepali businesses";
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      "content",
      "Describe your business and NIRMAAN writes your website, adds your menu and takes orders by cash on delivery and WhatsApp."
    );
  }, []);

  const wa = WHATSAPP.replace(/[^0-9]/g, "");
  const cta = user ? "/dashboard" : "/register";

  return (
    <div className="bg-cream text-slate-900">
      <header className="sticky top-0 z-30 border-b border-sage-200 bg-cream/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-forest-900 font-bold text-amber-400">N</span>
            <span className="text-lg font-bold tracking-wide text-forest-900">NIRMAAN</span>
          </Link>
          <nav className="hidden gap-6 text-sm text-slate-600 md:flex">
            <a href="#how" className="hover:text-slate-900">How it works</a>
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#assistant" className="hover:text-slate-900">AI assistant</a>
            <a href="#roadmap" className="hover:text-slate-900">Roadmap</a>
            <a href="#faq" className="hover:text-slate-900">FAQ</a>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            {user ? (
              <Link to="/dashboard" className="rounded-full bg-forest-900 px-5 py-2 font-medium text-white hover:bg-forest-800">Dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="font-medium text-slate-700 hover:text-slate-900">Log in</Link>
                <Link to="/register" className="rounded-full bg-forest-900 px-5 py-2 font-medium text-white hover:bg-forest-800">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden px-5 py-16 md:py-24">
        <motion.span
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-amber-300/30 blur-3xl"
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 md:grid-cols-2">
          <Stagger className="space-y-6">
            <Item><span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Early access · Made in Nepal</span></Item>
            <Item><h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">Your business website, <span className="text-forest-700">written by AI.</span></h1></Item>
            <Item>
              <p className="text-lg text-slate-600">
                Describe what you sell. NIRMAAN writes your website, adds your menu and takes orders by cash on delivery
                and WhatsApp. Built for local businesses in Nepal.
              </p>
            </Item>
            <Item className="flex flex-wrap gap-3">
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                <Link to={cta} className="block rounded-full bg-amber-500 px-7 py-3 font-semibold text-forest-950 shadow-md hover:bg-amber-400">
                  {user ? "Open my dashboard" : "Get started"}
                </Link>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                <a href="#how" className="block rounded-full border border-sage-300 bg-white px-7 py-3 font-semibold hover:bg-sage-100">See how it works</a>
              </motion.div>
            </Item>
            <Item><p className="text-xs text-slate-500">Cafes and restaurants first. More business types are coming.</p></Item>
          </Stagger>
          <div className="space-y-3">
            <SiteMock />
            <p className="text-center text-xs text-slate-500">Sample site layout</p>
          </div>
        </div>
      </section>

      <section id="how" className="border-y border-sage-200 bg-white px-5 py-20">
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

      <section id="features" className="px-5 py-20">
        <div className="mx-auto max-w-6xl space-y-12">
          <Reveal className="space-y-2 text-center">
            <h2 className="text-3xl font-bold tracking-tight">What you get today</h2>
            <p className="text-slate-600">Everything below works now.</p>
          </Reveal>
          <Stagger onView className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <Item key={f.title}>
                <HoverCard className="h-full">
                  <div className="h-full space-y-3 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-forest-900 text-amber-400">
                      <f.icon className="h-5 w-5" />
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

      <section className="px-5 pb-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-5">
          <Reveal className="space-y-4 md:col-span-2">
            <h2 className="text-3xl font-bold tracking-tight">Run your orders from one clear dashboard.</h2>
            <p className="text-slate-600">
              See today&apos;s orders, what needs your attention and your sales at a glance. New orders show up with a sound
              alert while the page is open.
            </p>
            <p className="text-xs text-slate-500">Sample data shown.</p>
          </Reveal>
          <Reveal className="md:col-span-3" delay={0.1}>
            <DashMock />
          </Reveal>
        </div>
      </section>

      <section id="assistant" className="bg-forest-950 px-5 py-20 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2">
          <Reveal className="space-y-5">
            <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-black">Coming soon</span>
            <h2 className="text-3xl font-bold tracking-tight">An AI assistant that talks to your customers.</h2>
            <p className="text-sage-200">
              Customers ask questions in English or Nepali. The assistant answers from your menu and prices, and sends
              the order to your dashboard. The conversation on the right is a sample of how it will work. It is not a
              live chat yet.
            </p>
            <ul className="space-y-2 text-sm text-sage-100">
              {["Answers from your own menu and prices", "Understands English and Nepali", "Orders land in your orders page"].map((t) => (
                <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-amber-400" /> {t}</li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1}><ChatDemo /></Reveal>
        </div>
      </section>

      <section id="roadmap" className="px-5 py-20">
        <div className="mx-auto max-w-6xl space-y-12">
          <Reveal className="space-y-2 text-center">
            <h2 className="text-3xl font-bold tracking-tight">What we are building next</h2>
            <p className="text-slate-600">Planned, not promised. The order may change as we learn from real shops.</p>
          </Reveal>
          <Stagger onView className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ROADMAP.map((r) => (
              <Item key={r.title} className="space-y-2 rounded-3xl border border-dashed border-sage-300 bg-white p-6">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Planned</span>
                <h3 className="font-semibold">{r.title}</h3>
                <p className="text-sm text-slate-600">{r.text}</p>
              </Item>
            ))}
          </Stagger>
        </div>
      </section>

      <section id="faq" className="border-y border-sage-200 bg-white px-5 py-20">
        <div className="mx-auto max-w-3xl space-y-8">
          <Reveal><h2 className="text-center text-3xl font-bold tracking-tight">Questions</h2></Reveal>
          <Stagger onView className="space-y-3">
            {FAQ.map((f) => (
              <Item key={f.q}>
                <details className="group rounded-2xl border border-sage-200 bg-cream px-6 py-4">
                  <summary className="cursor-pointer list-none font-semibold">
                    <span className="flex items-center justify-between gap-4">
                      {f.q}
                      <span className="text-xl text-forest-700 transition-transform group-open:rotate-45">+</span>
                    </span>
                  </summary>
                  <p className="mt-3 text-sm text-slate-600">{f.a}</p>
                </details>
              </Item>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="px-5 py-24 text-center">
        <Reveal className="mx-auto max-w-2xl space-y-5">
          <h2 className="text-3xl font-bold tracking-tight">Ready to put your business online?</h2>
          <p className="text-slate-600">Create your account, describe your business, and review your first website today.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link to={cta} className="block rounded-full bg-amber-500 px-7 py-3 font-semibold text-forest-950 shadow-md hover:bg-amber-400">
                {user ? "Open my dashboard" : "Get started"}
              </Link>
            </motion.div>
            {wa && (
              <a href={"https://wa.me/" + wa} target="_blank" rel="noreferrer" className="rounded-full border border-sage-300 bg-white px-7 py-3 font-semibold hover:bg-sage-100">
                Talk to us on WhatsApp
              </a>
            )}
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-sage-200 bg-white px-5 py-8 text-sm text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>&copy; {new Date().getFullYear()} NIRMAAN</span>
          <div className="flex gap-4">
            <Link to="/privacy" className="underline">Privacy notice</Link>
            <Link to="/login" className="underline">Log in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}