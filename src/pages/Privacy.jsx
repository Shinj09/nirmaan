import { Link } from "react-router-dom";

// Put your real contact email here before you share NIRMAAN with other people.
const CONTACT_EMAIL = "nirmaan.support@gmail.com";

export default function Privacy() {
  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto bg-white border rounded-xl p-6 space-y-5 text-sm leading-relaxed text-slate-800">
        <h1 className="text-2xl font-bold">Privacy notice</h1>
        <p className="text-xs text-slate-500">Last updated: November 2026</p>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Who this applies to</h2>
          <p>
            NIRMAAN provides the software that local businesses use to run their websites and take orders. Each website
            belongs to a business (&quot;the store&quot;). When you order from a store, you share your details with that
            store, and NIRMAAN keeps them safe on the store&apos;s behalf.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">What we collect when you place an order</h2>
          <p>
            Your name, phone number, delivery address, an optional note, and the items and total of your order. We do not
            collect card or bank details. Payment is cash on delivery.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Why we collect it</h2>
          <p>So the store can prepare your order, deliver it and contact you about it.</p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Who can see it</h2>
          <p>
            The store and its staff can see your order details. The technical services that run NIRMAAN (Supabase for the
            database and Cloudflare for hosting) process the data so the website works. We do not sell your information.
            Customer order details are never sent to AI services.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Store owners</h2>
          <p>
            If you create a store, we keep your email address and your business details. Your password is handled by our
            login provider, and we never see it. The AI builder sends your business description, the messages you type to it and any photos you add to Google&apos;s Gemini service, to write website text and to read menus you paste or photograph. The assistant in your dashboard also uses Gemini: to answer your questions it sends your messages and photos, your item names and prices, your latest order numbers, totals and statuses, the subjects of your latest enquiries, and your staff names with today&apos;s attendance. It never sends customers&apos; names, phone numbers or addresses, and for students it sends only how many are present in each class. The assistant on our home page also sends visitors&apos; questions to Gemini, so please do not type personal details into it. For that assistant we keep only a scrambled form of your internet address for a few days, to stop misuse.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">How long we keep it</h2>
          <p>
            Stores keep orders for as long as they need them to run their business. You can ask the store to delete your
            details.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base">Questions or requests</h2>
          <p>
            Ask the store directly
            {CONTACT_EMAIL ? (
              <>
                , or contact NIRMAAN at{" "}
                <a className="underline" href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
              </>
            ) : null}
            .
          </p>
        </section>

        <Link to="/" className="underline">Back to home</Link>
      </div>
    </main>
  );
}