import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";

const SLIDES = [
  { title: "Your website, written by AI", text: "Describe your business and get a full website to review in minutes." },
  { title: "Take orders on your phone", text: "Customers order with cash on delivery, and you see every order in one place." },
  { title: "Share it with a QR code", text: "Print a poster for your tables and let customers scan to order." },
];

export default function AuthLayout({ title, subtitle, children, footer }) {
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 4500);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="grid min-h-screen bg-cream lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-forest-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <motion.span
          className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-amber-500/20"
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-forest-700/60"
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />
        <Link to="/" className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-500 text-lg font-bold text-forest-950">N</span>
          <span className="text-xl font-bold tracking-wide">NIRMAAN</span>
        </Link>

        <div className="relative max-w-md">
          <div className="min-h-[9rem]">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.4 }}
              >
                <h2 className="text-3xl font-bold leading-tight">{SLIDES[slide].title}</h2>
                <p className="mt-3 text-sage-200">{SLIDES[slide].text}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="mt-6 flex gap-2" aria-hidden="true">
            {SLIDES.map((_, i) => (
              <motion.span
                key={i}
                className="h-2 rounded-full bg-amber-500"
                animate={{ width: i === slide ? 28 : 8, opacity: i === slide ? 1 : 0.4 }}
                transition={{ duration: 0.3 }}
              />
            ))}
          </div>
        </div>

        <p className="relative text-xs text-sage-300">Made in Nepal, for local businesses.</p>
      </div>

      <div className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <Link to="/" className="mb-8 flex items-center gap-2 lg:hidden">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-500 font-bold text-forest-950">N</span>
          <span className="font-bold tracking-wide text-forest-900">NIRMAAN</span>
        </Link>
        <motion.div
          className="mx-auto w-full max-w-sm"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-6 text-sm text-slate-600">{footer}</div>
        </motion.div>
      </div>
    </div>
  );
}