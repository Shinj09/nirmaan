import PageHeader from "../components/ui/PageHeader.jsx";
import { PageSkeleton } from "../components/ui/Skeleton.jsx";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "../contexts/ShellContext.js";
import QRCode from "qrcode";
import { hasModule } from "../platform/registry.js";
import { supabase } from "../lib/supabase.js";

export default function Share() {
  const { business, ready } = useShell();
  const [hasSite, setHasSite] = useState(false);
  const [published, setPublished] = useState(false);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState("");
  const [loading, setLoading] = useState(true);

  const businessId = business?.id;
  useEffect(() => {
    if (!ready) return;
    if (!businessId) return setLoading(false);
    supabase.from("websites").select("is_published").eq("business_id", businessId).maybeSingle().then(({ data }) => {
      if (data) {
        setHasSite(true);
        setPublished(data.is_published);
      }
      setLoading(false);
    });
  }, [ready, businessId]);

  const link = business ? window.location.origin + "/s/" + business.slug : "";
  const onLocalhost = /localhost|127\.0\.0\.1/.test(window.location.hostname);

  useEffect(() => {
    if (!link) return;
    QRCode.toDataURL(link, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQr)
      .catch(() => setQr(""));
  }, [link]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("Link copied.");
    } catch {
      setCopied("Could not copy. Select the link and copy it by hand.");
    }
  }

  if (loading) return <PageSkeleton />;

  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6 space-y-2">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  const ordering = hasModule(business, "commerce.orders");
  const whatsappShare =
    "https://wa.me/?text=" + encodeURIComponent(business.name + (ordering ? " - order online: " : ": ") + link);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-5 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <PageHeader title="Share your website" className="print:hidden" />

        <div className="space-y-3 print:hidden">
          {onLocalhost && (
            <p className="text-sm bg-amber-50 border border-amber-300 rounded-2xl p-4">
              You are on your laptop test address, so this link and QR code will not work for customers. Open this page
              from your live website address to get the real ones.
            </p>
          )}
          {!hasSite && (
            <p className="text-sm bg-amber-50 border border-amber-300 rounded-2xl p-4">
              You do not have a website yet. Create it on the <Link to="/dashboard" className="underline">dashboard</Link> first.
            </p>
          )}
          {hasSite && !published && (
            <p className="text-sm bg-amber-50 border border-amber-300 rounded-2xl p-4">
              Your website is not published yet, so customers will see a &quot;not found&quot; page. Publish it on the{" "}
              <Link to="/dashboard" className="underline">dashboard</Link> before you share the link.
            </p>
          )}

          <section className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Your link</h2>
            <p className="text-sm break-all rounded-md bg-slate-50 border px-3 py-2">{link}</p>
            <div className="flex flex-wrap gap-3 text-sm">
              <button onClick={copyLink} className="bg-slate-900 text-white inline-flex min-h-11 items-center rounded-full px-5 font-medium">Copy link</button>
              <a href={whatsappShare} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full px-5 font-medium text-white" style={{ backgroundColor: "#25D366" }}>
                Share on WhatsApp
              </a>
              <a href={link} target="_blank" rel="noreferrer" className="border inline-flex min-h-11 items-center rounded-full px-5 font-medium">Open my website</a>
            </div>
            {copied && <p className="text-sm text-green-700">{copied}</p>}
          </section>

          <section className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">QR code poster</h2>
            <p className="text-sm text-slate-600">
              Print the poster below and put it on tables, the counter or the door. Customers scan it with their phone
              camera to open your website{ordering ? " and order" : ""}.
            </p>
            <div className="flex flex-wrap gap-3 text-sm">
              <button onClick={() => window.print()} className="bg-slate-900 text-white inline-flex min-h-11 items-center rounded-full px-5 font-medium">Print poster</button>
              {qr && (
                <a href={qr} download={business.slug + "-qr.png"} className="border inline-flex min-h-11 items-center rounded-full px-5 font-medium">Download QR image</a>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Scan the code with your own phone before you print it, to check that it opens your website.
            </p>
          </section>
        </div>

        <section className="mx-auto max-w-sm bg-white border rounded-2xl p-8 text-center space-y-4 print:border-0 print:max-w-none">
          <p className="text-sm uppercase tracking-widest text-slate-500">{ordering ? "Scan to order" : "Scan to visit our website"}</p>
          <h2 className="text-3xl font-extrabold">{business.name}</h2>
          {qr ? (
            <img src={qr} alt={"QR code for " + business.name} className="mx-auto w-64 h-64 print:w-96 print:h-96" />
          ) : (
            <p className="text-sm text-slate-500">Making your QR code...</p>
          )}
          <p className="text-xs break-all text-slate-500">{link}</p>
        </section>
      </div>
    </main>
  );
}