import { buttonLook, ink, safeImage } from "./siteLook.js";

// The top banner, in the five shapes of siteLayout.js (heroStyle). Without a photo, "split" and "minimal" show
// only text, and the others draw a soft glow in the button colour.

function Words({ section, theme, light = false, left = false }) {
  const btn = buttonLook(theme);
  return (
    <div className={"space-y-6 " + (left ? "" : "mx-auto max-w-3xl")}>
      <h1 style={light ? undefined : { color: ink(theme) }} className="text-4xl @2xl:text-6xl font-bold tracking-tight leading-[1.08] text-balance">
        {section.heading}
      </h1>
      {section.subheading && (
        <p className={"text-lg @2xl:text-xl text-balance " + (light ? "opacity-90" : "text-slate-600")}>{section.subheading}</p>
      )}
      {section.buttonText && (
        <a href={section.buttonLink} style={btn.style} className={"inline-block px-7 py-3.5 " + btn.className}>
          {section.buttonText}
        </a>
      )}
    </div>
  );
}

function Backdrop({ img, theme, left = false }) {
  if (!img) {
    return (
      <div
        className="absolute inset-0 opacity-40"
        style={{ background: "radial-gradient(60% 80% at 80% 0%, " + theme.accentColor + "55, transparent 70%)" }}
      />
    );
  }
  return (
    <>
      <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className={"absolute inset-0 " + (left ? "bg-gradient-to-r from-black/75 via-black/55 to-black/30" : "bg-gradient-to-b from-black/45 via-black/55 to-black/70")} />
    </>
  );
}

export default function Hero({ section, theme }) {
  const img = safeImage(section.imageUrl);
  const style = theme.heroStyle || "cover";

  if (style === "split" && img) {
    return (
      <section data-hero className="bg-white px-6 py-12 @2xl:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 @3xl:grid-cols-2">
          <Words section={section} theme={theme} left />
          <img src={img} alt="" className="aspect-[4/3] w-full rounded-3xl object-cover @3xl:aspect-square" />
        </div>
      </section>
    );
  }
  if (style === "minimal" || style === "split") {
    const left = theme.headingAlign === "left";
    return (
      <section data-hero className={"bg-white px-6 pt-16 @2xl:pt-28 " + (left ? "" : "text-center ") + (img ? "" : "pb-12 @2xl:pb-20")}>
        <div className="mx-auto max-w-6xl space-y-12">
          <Words section={section} theme={theme} left={left} />
          {img && <img src={img} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover @2xl:aspect-[21/9]" />}
        </div>
      </section>
    );
  }
  if (style === "framed") {
    return (
      <section data-hero className="bg-white p-3 @2xl:p-6">
        <div style={{ backgroundColor: theme.primaryColor }} className="relative overflow-hidden rounded-3xl px-6 py-20 text-center text-white @2xl:py-32">
          <Backdrop img={img} theme={theme} />
          <div className="relative"><Words section={section} theme={theme} light /></div>
        </div>
      </section>
    );
  }
  const left = style === "left";
  return (
    <section
      data-hero
      style={{ backgroundColor: theme.primaryColor }}
      className={"relative overflow-hidden text-white px-6 " + (left ? "pb-14 pt-32 @2xl:pb-20 @2xl:pt-52" : "py-20 @2xl:py-32 text-center")}
    >
      <Backdrop img={img} theme={theme} left={left} />
      <div className={"relative " + (left ? "mx-auto max-w-6xl" : "")}>
        <div className={left ? "max-w-2xl" : ""}><Words section={section} theme={theme} light left={left} /></div>
      </div>
    </section>
  );
}
