import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles, ShoppingBag, MessageCircle, Smartphone, Languages,
  LayoutDashboard, ClipboardList, Palette, Check,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext.jsx";
import ChatDemo from "../components/landing/ChatDemo.jsx";

// Optional: your WhatsApp number, digits only with country code (for example 9779812345678).
// When set, a "Talk to us on WhatsApp" button appears.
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
  { title: "Order alerts", text: "A sound and flashing badge when a new order arrives." },
  { title: "Share page with QR code", text: "A printable QR code for table stickers and posters." },
  { title: "Customer chat assistant", text: "An AI that answers customer questions and takes orders, as in the sample above." },
  { title: "Nepali dashboard", text: "Switch the whole dashboard and checkout to Nepali." },
  { title: "Delivery partners", text: "Send orders to courier services." },
  { title: "Analytics", text: "Sales and best sellers at a glance." },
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
    <div className="mx-auto w-full max-w-sm rounded-2xl border bg-white shadow-xl overflow-hidden" aria-hidden="true">
      <div className="flex items-center gap-1.5 px-3 py-2 border-b bg-slate-50">
        <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-green-300" />
        <span className="ml-2 text-[10px] text-slate-400">your-business</span>
      </div>
      <div className="px-4 py-2 border-b flex items-center justify-between">
        <span className="font-bold text-amber-800 text-sm">Sample Cafe</span>
        <span className="text-[10px] text-slate-500">About · Menu · Contact</span>
      </div>
      <div className="bg-amber-800 text-white text-center px-4 py-8 space-y-2">
        <p className="font-bold text-lg">Fresh momo, every day</p>
        <p className="text-xs opacity-90">Find us in Ratnanagar</p>
        <span className="inline-block rounded-full bg-amber-400 text-black text-xs font-semibold px-4 py-1.5">Order on WhatsApp</span>
      </div>
      <div className="p-4 space-y-2 bg-slate-50">
        {[["Chicken Momo", "Rs. 180"], ["Masala Tea", "Rs. 50"]].map(([n, p]) => (
          <div key={n} className="flex items-center justify-between rounded-lg border bg-white px-3 py-2 text-sm">
            <span>{n}</span>
            <span className="font-bold text-amber-800">{p}</span>
          </div>
        ))}
        <div className="rounded-full bg-amber-800 text-white text-center text-xs py-2 font-semibold">View cart · 2 items · Rs. 230</div>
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

  return (
    <div className="bg-stone-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-5 py-3 flex items-center justify-between gap-4">
          <Link to="/" className="font-extrabold tracking-wide text-amber-800 text-lg">NIRMAAN</Link>
          <nav className="hidden md:flex gap-6 text-sm text-slate-600">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#assistant">AI assistant</a>
            <a href="#roadmap">Roadmap</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            {user ? (
              <Link to="/dashboard" className="rounded-full bg-slate-900 text-white px-4 py-2">Dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="text-slate-700">Log in</Link>
                <Link to="/register" className="rounded-full bg-slate-900 text-white px-4 py-2">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="px-5 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="inline-block rounded-full bg-amber-100 text-amber-900 text-xs font-semibold px-3 py-1">Early access · Made in Nepal</span>
            <h1 className="text-4xl md:text-5xl font-extrabold leading-tight">Your business website, written by AI.</h1>
            <p className="text-lg text-slate-600">
              Describe what you sell. NIRMAAN writes your website, adds your menu and takes orders by cash on delivery
              and WhatsApp. Built for local businesses in Nepal.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to={user ? "/dashboard" : "/register"} className="rounded-full bg-amber-600 text-white font-semibold px-6 py-3">
                {user ? "Open my dashboard" : "Get started"}
              </Link>
              <a href="#how" className="rounded-full border border-slate-300 px-6 py-3 font-semibold">See how it works</a>
            </div>
            <p className="text-xs text-slate-500">Cafes and restaurants first. More business types are coming.</p>
          </div>
          <div className="space-y-2">
            <SiteMock />
            <p className="text-center text-xs text-slate-500">Sample site layout</p>
          </div>
        </div>
      </section>

      <section id="how" className="px-5 py-16 bg-white border-y">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-bold">From idea to live website in three steps</h2>
            <p className="text-slate-600">No developer, no design skills.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border bg-stone-50 p-6 space-y-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-600 text-white font-bold">{s.n}</span>
                <h3 className="font-semibold text-lg">{s.title}</h3>
                <p className="text-sm text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="px-5 py-16">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-bold">What you get today</h2>
            <p className="text-slate-600">Everything below works now.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border bg-white p-5 space-y-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <f.icon className="w-5 h-5" />
                </span>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="text-sm text-slate-600">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="assistant" className="px-5 py-16 bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center">
          <div className="space-y-5">
            <span className="inline-block rounded-full bg-amber-400 text-black text-xs font-semibold px-3 py-1">Coming soon</span>
            <h2 className="text-3xl font-bold">An AI assistant that talks to your customers.</h2>
            <p className="text-slate-300">
              Customers ask questions in English or Nepali. The assistant answers from your menu and prices, and sends
              the order to your dashboard. The conversation on the right is a sample of how it will work. It is not a
              live chat yet.
            </p>
            <ul className="space-y-2 text-sm text-slate-200">
              {["Answers from your own menu and prices", "Understands English and Nepali", "Orders land in your orders page"].map((t) => (
                <li key={t} className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-400" /> {t}</li>
              ))}
            </ul>
          </div>
          <ChatDemo />
        </div>
      </section>

      <section id="roadmap" className="px-5 py-16">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-bold">What we are building next</h2>
            <p className="text-slate-600">Planned, not promised. The order may change as we learn from real shops.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {ROADMAP.map((r) => (
              <div key={r.title} className="rounded-2xl border border-dashed bg-white p-5 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Planned</span>
                <h3 className="font-semibold">{r.title}</h3>
                <p className="text-sm text-slate-600">{r.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="px-5 py-16 bg-white border-y">
        <div className="max-w-3xl mx-auto space-y-8">
          <h2 className="text-3xl font-bold text-center">Questions</h2>
          <div className="space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="rounded-xl border bg-stone-50 px-5 py-4">
                <summary className="cursor-pointer font-semibold">{f.q}</summary>
                <p className="mt-2 text-sm text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 py-20 text-center">
        <div className="max-w-2xl mx-auto space-y-5">
          <h2 className="text-3xl font-bold">Ready to put your business online?</h2>
          <p className="text-slate-600">Create your account, describe your business, and review your first website today.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to={user ? "/dashboard" : "/register"} className="rounded-full bg-amber-600 text-white font-semibold px-6 py-3">
              {user ? "Open my dashboard" : "Get started"}
            </Link>
            {wa && (
              <a href={"https://wa.me/" + wa} target="_blank" rel="noreferrer" className="rounded-full border border-slate-300 px-6 py-3 font-semibold">
                Talk to us on WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      <footer className="px-5 py-8 border-t bg-white text-sm text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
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