import PageLoading from "../components/common/PageLoading.jsx";
import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { publicFunction, publicRpc } from "../lib/publicApi.js";
import { applyPath } from "../lib/admissions.js";
import { bookPath } from "../lib/booking.js";
import { orderPath, paymentOptions } from "../lib/payments.js";
import { validateSite } from "../templates/schema.js";
import { HOME, pageList } from "../templates/sitePages.js";
import { safeImage } from "../components/builder/siteLook.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";

export default function PublicSite() {
  const { slug, page = HOME } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", site: null, products: [], payments: paymentOptions(null), ordering: false, bot: false });
  // Set when a school has online admissions open: the website then shows an "Apply online" bar.
  const [admission, setAdmission] = useState(/** @type {null | {session: string, href: string}} */ (null));
  // Set when a salon takes online bookings: the website then shows a "Book a time online" bar.
  const [booking, setBooking] = useState(/** @type {null | {href: string}} */ (null));

  // Registration, PAN and complaint contact, when the owner shows them.
  const [legal, setLegal] = useState(null);

  useEffect(() => {
    async function load() {
      // Asked together with the rest, so the details and the booking bar do not wait for the items.
      const details = publicRpc("public_business_details", { p_slug: slug });
      const times = publicRpc("booking_page", { p_slug: slug });
      const [siteRes, productsRes, payRes] = await Promise.all([
        publicRpc("get_public_site", { p_slug: slug }),
        publicRpc("get_public_products", { p_slug: slug }),
        publicRpc("payment_options", { p_slug: slug }),
      ]);
      if (siteRes.error || !siteRes.data) return setState({ status: "notfound", site: null, products: [], payments: paymentOptions(null), ordering: false, bot: false });
      const result = validateSite(siteRes.data); // validate again before drawing
      if (!result.ok) return setState({ status: "notfound", site: null, products: [], payments: paymentOptions(null), ordering: false, bot: false });
      // The browser tab shows the business's own logo, when it has one, instead of NIRMAAN's.
      const logo = safeImage(result.data.brand.logoUrl);
      if (logo) for (const link of document.querySelectorAll('link[rel="icon"]')) link.setAttribute("href", logo);
      const products = !productsRes.error && Array.isArray(productsRes.data) ? productsRes.data : [];
      setState({ status: "ok", site: result.data, products, payments: paymentOptions(payRes.data), ordering: payRes.data?.orders !== false, bot: payRes.data?.bot === true });
      details.then(({ data }) => setLegal(data ?? null));
      if (result.data.industry === "school") {
        const form = await publicRpc("admission_form", { p_slug: slug });
        if (form.data?.open) setAdmission({ session: String(form.data.session ?? ""), href: applyPath(slug) });
      } else {
        // Only salons get an answer. Asked for every kind of website, because older salon websites do not say what they are.
        const page = await times;
        if (page.data?.open && page.data.services?.length > 0) setBooking({ href: bookPath(slug) });
      }
    }
    load();
  }, [slug]);

  // The browser tab names the page that is open.
  const open = state.site && pageList(state.site).find((p) => p.slug === page);
  useEffect(() => {
    if (!state.site) return;
    const { seo, brand } = state.site;
    document.title = open && open.slug !== HOME ? open.title + " | " + brand.name : seo.title || brand.name;
  }, [state.site, open]);

  // The browser sends only item IDs and quantities. The database decides the prices.
  async function placeOrder({ name, phone, address, note, items, payment, method }) {
    const { data, error } = await publicRpc("place_order", {
      p_slug: slug,
      p_name: name,
      p_phone: phone,
      p_address: address,
      p_note: note,
      p_items: items,
      // Sent only for QR payment: no method means the customer agrees with the store on WhatsApp.
      ...(payment === "qr" ? { p_payment: "qr" } : {}),
    });
    if (error) return { ok: false, error: error.message };
    // The customer continues on the order's own page: to the payment QR, or to WhatsApp. Nothing is confirmed yet.
    if (data.payment === "qr" || data.payment === "whatsapp") {
      navigate(orderPath(slug, data.token), { state: { name, method } });
      // The store hears of an order to agree on. An unpaid "pay first" order rings nobody (claim_order_alert decides).
      if (data.payment === "whatsapp") publicFunction("notify-enquiry", { order: data.token });
      return { ok: true, orderNo: data.order_no, total: data.total, paying: true };
    }
    if (typeof data.token === "string") publicFunction("notify-enquiry", { order: data.token });
    return { ok: true, orderNo: data.order_no, total: data.total };
  }

  // The chat bot suggests items for the cart. It cannot order: that stays with the visitor and placeOrder().
  async function askBot(messages, cart) {
    const { data, error } = await publicFunction("shop-bot", { slug, messages, cart });
    return error ? { error: error.message } : data;
  }

  // Enquiries are written only by the submit_enquiry database function, which checks every field.
  async function sendEnquiry({ kind, name, phone, email, subject, message, preferredTime }) {
    const { data, error } = await publicRpc("submit_enquiry", {
      p_slug: slug,
      p_kind: kind,
      p_name: name,
      p_phone: phone,
      p_email: email,
      p_subject: subject,
      p_message: message,
      p_preferred_time: preferredTime,
    });
    // Only messages written for visitors are shown; anything else becomes a plain sentence.
    if (error) return { error: /^[A-Z][^<>]{3,120}\.$/.test(error.message) ? error.message : "Sorry, your message could not be sent. Please call us." };
    // Ask for the owner's phone alert. The visitor does not wait for it, and it cannot fail the send.
    if (typeof data?.id === "string") publicFunction("notify-enquiry", { id: data.id });
    return { ok: true };
  }

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "notfound") {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-slate-600">This website was not found or is not published yet.</p>
      </main>
    );
  }
  // The owner renamed or removed this page: old links go to Home instead of an error.
  const base = "/s/" + slug;
  if (!open) return <Navigate to={base} replace />;
  return <SiteRenderer page={page} anchor={hash} basePath={base} onPage={(to, spot) => navigate(base + (to ? "/" + to : "") + spot)} site={state.site} products={state.products} payments={state.payments} onPlaceOrder={state.ordering ? placeOrder : undefined} onAsk={state.bot ? askBot : undefined} onEnquire={sendEnquiry} admission={admission} booking={booking} legal={legal} animated />;
}