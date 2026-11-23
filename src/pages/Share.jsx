import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../contexts/AuthContext.jsx";

export default function Share() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [hasSite, setHasSite] = useState(false);
  const [published, setPublished] = useState(false);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("memberships")
        .select("businesses(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (data && data.length > 0 && data[0].businesses) {
        const b = data[0].businesses;
        setBusiness(b);
        const siteRes = await supabase
          .from("websites")
          .select("is_published")
          .eq("business_id", b.id)
          .maybeSingle();
        if (siteRes.data) {
          setHasSite(true);
          setPublished(siteRes.data.is_published);
        }
      }
      setLoading(false);
    }
    load();
  }, [user.id]);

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

  if (loading) return <p className="p-6">Loading...</p>;

  if (!business) {
    return (
      <main className="min-h-screen bg-slate-50 p-6 space-y-2">
        <p>Create your business first.</p>
        <Link to="/dashboard" className="underline">Go to dashboard</Link>
      </main>
    );
  }

  const whatsappShare =
    "https://wa.me/?text=" + encodeURIComponent(business.name + " - order online: " + link);

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between print:hidden">
          <h1 className="text-2xl font-bold">Share your website</h1>
          <Link to="/dashboard" className="text-sm underline">&larr; Dashboard</Link>
        </header>

        <div className="space-y-3 print:hidden">
          {onLocalhost && (
            <p className="text-sm bg-amber-50 border border-amber-300 rounded-md p-3">
              You are on your laptop test address, so this link and QR code will not work for customers. Open this page
              from your live website address to get the real ones.
            </p>
          )}
          {!hasSite && (
            <p className="text-sm bg-amber-50 border border-amber-300 rounded-md p-3">
              You do not have a website yet. Create it on the <Link to="/dashboard" className="underline">dashboard</Link> first.
            </p>
          )}
          {hasSite && !published && (
            <p className="text-sm bg-amber-50 border border-amber-300 rounded-md p-3">
              Your website is not published yet, so customers will see a &quot;not found&quot; page. Publish it on the{" "}
              <Link to="/dashboard" className="underline">dashboard</Link> before you share the link.
            </p>
          )}

          <section className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">Your link</h2>
            <p className="text-sm break-all rounded-md bg-slate-50 border px-3 py-2">{link}</p>
            <div className="flex flex-wrap gap-3 text-sm">
              <button onClick={copyLink} className="bg-slate-900 text-white rounded-md px-4 py-2">Copy link</button>
              <a href={whatsappShare} target="_blank" rel="noreferrer" className="rounded-md px-4 py-2 text-white" style={{ backgroundColor: "#25D366" }}>
                Share on WhatsApp
              </a>
              <a href={link} target="_blank" rel="noreferrer" className="border rounded-md px-4 py-2">Open my website</a>
            </div>
            {copied && <p className="text-sm text-green-700">{copied}</p>}
          </section>

          <section className="bg-white border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold">QR code poster</h2>
            <p className="text-sm text-slate-600">
              Print the poster below and put it on tables, the counter or the door. Customers scan it with their phone
              camera to open your menu and order.
            </p>
            <div className="flex flex-wrap gap-3 text-sm">
              <button onClick={() => window.print()} className="bg-slate-900 text-white rounded-md px-4 py-2">Print poster</button>
              {qr && (
                <a href={qr} download={business.slug + "-qr.png"} className="border rounded-md px-4 py-2">Download QR image</a>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Scan the code with your own phone before you print it, to check that it opens your website.
            </p>
          </section>
        </div>

        <section className="mx-auto max-w-sm bg-white border rounded-2xl p-8 text-center space-y-4 print:border-0 print:max-w-none">
          <p className="text-sm uppercase tracking-widest text-slate-500">Scan to order</p>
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