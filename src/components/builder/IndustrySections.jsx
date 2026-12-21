import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Quote } from "lucide-react";
import { ENQUIRY_TEXT } from "../../templates/industries.js";
import { buttonLook, PHONE_RE, EMAIL_RE, radiusOf, safeImage } from "./siteLook.js";

// Website sections added with Industry packs. Every component receives data that already
// passed validateSite(), and draws nothing when its list is empty.

// Grid columns that fit the number of cards, so 2 cards sit centred instead of leaving a gap.
function cols(count) {
  if (count <= 1) return "max-w-md mx-auto";
  if (count === 2 || count === 4) return "@md:grid-cols-2 max-w-3xl mx-auto";
  return "@md:grid-cols-2 @3xl:grid-cols-3";
}

function Title({ theme, children, center = true }) {
  return (
    <h2 style={{ color: theme.primaryColor }} className={"text-3xl @2xl:text-4xl font-bold tracking-tight " + (center ? "text-center" : "")}>
      {children}
    </h2>
  );
}

export function Services({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section id="services" className="px-6 py-16 @2xl:py-24 bg-white">
      <div className="max-w-5xl mx-auto space-y-10">
        <div className="space-y-3 text-center">
          <Title theme={theme}>{section.heading}</Title>
          {section.intro && <p className="mx-auto max-w-2xl text-slate-600 text-balance">{section.intro}</p>}
        </div>
        <div className={"grid gap-5 " + cols(section.items.length)}>
          {section.items.map((item, i) => (
            <article key={i} className="group flex flex-col rounded-2xl border bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
              <span
                style={{ backgroundColor: theme.accentColor + "22", color: theme.primaryColor }}
                className="mb-4 grid h-10 w-10 place-items-center rounded-xl text-sm font-bold"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="text-lg font-semibold">{item.title}</h3>
              {item.description && <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{item.description}</p>}
              {item.price && (
                <p style={{ color: theme.primaryColor }} className="mt-4 border-t pt-4 font-bold">{item.price}</p>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Steps({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section id="process" className="px-6 py-16 @2xl:py-24 bg-slate-50">
      <div className="max-w-5xl mx-auto space-y-10">
        <Title theme={theme}>{section.heading}</Title>
        <ol className="grid gap-6 @2xl:grid-cols-2 @4xl:grid-flow-col @4xl:auto-cols-fr @4xl:grid-cols-none">
          {section.items.map((step, i) => (
            <li key={i} className="relative rounded-2xl bg-white p-6 shadow-sm">
              <span
                style={{ backgroundColor: theme.primaryColor, color: "#fff" }}
                className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 font-semibold">{step.title}</h3>
              {step.text && <p className="mt-1 text-sm text-slate-600">{step.text}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

export function Team({ section, theme }) {
  if (!section.members.length) return null;
  return (
    <section id="team" className="px-6 py-16 @2xl:py-24 bg-white">
      <div className="max-w-5xl mx-auto space-y-10">
        <Title theme={theme}>{section.heading}</Title>
        <div className="grid grid-cols-2 gap-5 @2xl:grid-cols-3 @4xl:grid-cols-4">
          {section.members.map((m, i) => {
            const photo = safeImage(m.photoUrl);
            return (
              <figure key={i} className="text-center">
                {photo ? (
                  <img src={photo} alt={m.name} loading="lazy" className="mx-auto aspect-square w-full max-w-40 rounded-2xl object-cover" />
                ) : (
                  <div
                    style={{ background: "linear-gradient(135deg, " + theme.primaryColor + ", " + theme.accentColor + ")" }}
                    className="mx-auto grid aspect-square w-full max-w-40 place-items-center rounded-2xl text-3xl font-bold text-white"
                    aria-hidden="true"
                  >
                    {initials(m.name)}
                  </div>
                )}
                <figcaption className="mt-3">
                  <p className="font-semibold">{m.name}</p>
                  {m.role && <p style={{ color: theme.primaryColor }} className="text-sm">{m.role}</p>}
                  {m.bio && <p className="mt-1 text-xs text-slate-600">{m.bio}</p>}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function Testimonials({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section id="reviews" className="px-6 py-16 @2xl:py-24 bg-slate-50">
      <div className="max-w-5xl mx-auto space-y-10">
        <Title theme={theme}>{section.heading}</Title>
        <div className={"grid gap-5 " + cols(section.items.length)}>
          {section.items.map((t, i) => (
            <figure key={i} className="flex flex-col rounded-2xl bg-white p-6 shadow-sm">
              <Quote style={{ color: theme.accentColor }} className="h-7 w-7" aria-hidden="true" />
              <blockquote className="mt-3 flex-1 leading-relaxed text-slate-700">{t.quote}</blockquote>
              <figcaption className="mt-5 border-t pt-4 text-sm">
                <span className="font-semibold">{t.name}</span>
                {t.role && <span className="text-slate-500"> · {t.role}</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

// Native <details> opens and closes without any script, and works with the keyboard and screen readers.
export function Faq({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section id="faq" className="px-6 py-16 @2xl:py-24 bg-white">
      <div className="max-w-3xl mx-auto space-y-8">
        <Title theme={theme}>{section.heading}</Title>
        <div className="divide-y rounded-2xl border">
          {section.items.map((q, i) => (
            <details key={i} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q.question}
                <span style={{ color: theme.primaryColor }} className="text-xl transition group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">{q.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Stats({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section style={{ backgroundColor: theme.primaryColor }} className="px-6 py-14 text-white">
      <div className="max-w-5xl mx-auto space-y-8">
        {section.heading && <h2 className="text-center text-2xl font-bold">{section.heading}</h2>}
        <dl className="grid grid-cols-2 gap-6 text-center @3xl:grid-cols-4">
          {section.items.map((s, i) => (
            <div key={i}>
              <dt className="sr-only">{s.label}</dt>
              <dd style={{ color: theme.accentColor }} className="text-4xl font-bold tracking-tight @2xl:text-5xl">{s.value}</dd>
              <dd className="mt-1 text-sm opacity-90">{s.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Notices({ section, theme }) {
  if (!section.items.length) return null;
  return (
    <section id="notices" className="px-6 py-16 @2xl:py-24 bg-slate-50">
      <div className="max-w-3xl mx-auto space-y-8">
        <Title theme={theme}>{section.heading}</Title>
        <ul className="space-y-3">
          {section.items.map((n, i) => (
            <li key={i} className="flex gap-4 rounded-2xl bg-white p-5 shadow-sm">
              {n.date && (
                <span
                  style={{ backgroundColor: theme.accentColor + "26", color: theme.primaryColor }}
                  className="h-fit shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  {n.date}
                </span>
              )}
              <div>
                <p className="font-semibold">{n.title}</p>
                {n.text && <p className="mt-1 text-sm text-slate-600">{n.text}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Cta({ section, theme }) {
  const btn = buttonLook(theme);
  return (
    <section className="px-6 py-14">
      <div
        style={{ background: "linear-gradient(135deg, " + theme.primaryColor + ", " + theme.primaryColor + "e6 60%, " + theme.accentColor + ")" }}
        className="max-w-5xl mx-auto rounded-3xl px-8 py-12 text-center text-white shadow-xl"
      >
        <h2 className="text-3xl font-bold text-balance">{section.heading}</h2>
        {section.text && <p className="mx-auto mt-3 max-w-2xl opacity-90">{section.text}</p>}
        {section.buttonText && (
          <a href={section.buttonLink} style={btn.style} className={"mt-6 inline-block px-7 py-3.5 " + btn.className}>
            {section.buttonText}
          </a>
        )}
      </div>
    </section>
  );
}

const EMPTY = { name: "", phone: "", email: "", subject: "", message: "", preferredTime: "", website: "" };

// The enquiry form. On the public site `onEnquire` sends it to the database; in the editor and
// builder previews there is no `onEnquire`, so the form is shown but cannot be sent.
export function Enquiry({ section, theme, brandName, onEnquire }) {
  const words = ENQUIRY_TEXT[section.kind] || ENQUIRY_TEXT.enquiry;
  const live = typeof onEnquire === "function";
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const btn = buttonLook(theme);
  const field =
    "w-full border bg-white px-4 py-3 text-sm outline-none transition focus:ring-2 focus:ring-offset-1 " + radiusOf(theme).replace("rounded-full", "rounded-xl");
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    if (!live) return;
    setError("");
    // Bots fill the hidden "website" field or send within a second or two: pretend it worked.
    if (form.website || Date.now() - openedAt.current < 2500) {
      setState("done");
      return;
    }
    if (!form.name.trim()) return setError("Please enter your name.");
    if (!PHONE_RE.test(form.phone.trim())) return setError("Please enter a valid phone number.");
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) return setError("Please check your email address.");
    setState("sending");
    const result = await onEnquire({
      kind: section.kind,
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      subject: form.subject.trim(),
      message: form.message.trim(),
      preferredTime: form.preferredTime.trim(),
    });
    if (result?.error) {
      setError(result.error);
      setState("idle");
    } else {
      setForm(EMPTY);
      setState("done");
    }
  }

  return (
    <section id="enquire" className="px-6 py-16 @2xl:py-24 bg-slate-50">
      <div className="max-w-5xl mx-auto grid gap-10 @3xl:grid-cols-[1fr_1.2fr] @3xl:items-start">
        <div className="space-y-3">
          <Title theme={theme} center={false}>{section.heading}</Title>
          {section.note && <p className="text-slate-600">{section.note}</p>}
          <p className="text-xs text-slate-500">
            Your details are sent only to {brandName} and used only to reply to you.
          </p>
        </div>

        {state === "done" ? (
          <div role="status" className="rounded-2xl bg-white p-8 text-center shadow-sm">
            <CheckCircle2 style={{ color: theme.primaryColor }} className="mx-auto h-10 w-10" />
            <p className="mt-3 font-semibold">{words.done}</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 shadow-sm" noValidate>
            <div className="grid gap-3 @md:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Your name</span>
                <input className={field} value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={100} autoComplete="name" required />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Phone</span>
                <input className={field} value={form.phone} onChange={(e) => update("phone", e.target.value)} maxLength={20} inputMode="tel" autoComplete="tel" required />
              </label>
            </div>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Email (optional)</span>
              <input className={field} type="email" value={form.email} onChange={(e) => update("email", e.target.value)} maxLength={100} autoComplete="email" />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">{words.subject}</span>
              {section.subjectOptions.length ? (
                <select className={field} value={form.subject} onChange={(e) => update("subject", e.target.value)}>
                  <option value="">Choose one</option>
                  {section.subjectOptions.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input className={field} value={form.subject} onChange={(e) => update("subject", e.target.value)} maxLength={100} />
              )}
            </label>
            {section.askPreferredTime && (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Best time to call (optional)</span>
                <input className={field} value={form.preferredTime} onChange={(e) => update("preferredTime", e.target.value)} maxLength={60} placeholder="For example: weekdays after 4 pm" />
              </label>
            )}
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Message (optional)</span>
              <textarea className={field} rows={3} value={form.message} onChange={(e) => update("message", e.target.value)} maxLength={1000} />
            </label>
            {/* Hidden from people; bots that fill every field reveal themselves here. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => update("website", e.target.value)} />
              </label>
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={!live || state === "sending"}
              style={btn.style}
              className={"w-full px-6 py-3.5 disabled:cursor-not-allowed disabled:opacity-60 " + btn.className}
            >
              {state === "sending" ? "Sending..." : words.button}
            </button>
            {!live && <p className="text-center text-xs text-slate-500">Preview: this form works on your published website.</p>}
          </form>
        )}
      </div>
    </section>
  );
}
