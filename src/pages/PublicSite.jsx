import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { validateSite } from "../templates/schema.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";

export default function PublicSite() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: "loading", site: null, products: [] });

  useEffect(() => {
    async function load() {
      const [siteRes, productsRes] = await Promise.all([
        supabase.rpc("get_public_site", { p_slug: slug }),
        supabase.rpc("get_public_products", { p_slug: slug }),
      ]);
      if (siteRes.error || !siteRes.data) return setState({ status: "notfound", site: null, products: [] });
      const result = validateSite(siteRes.data); // validate again before drawing
      if (!result.ok) return setState({ status: "notfound", site: null, products: [] });
      document.title = result.data.seo.title || result.data.brand.name;
      const products = !productsRes.error && Array.isArray(productsRes.data) ? productsRes.data : [];
      setState({ status: "ok", site: result.data, products });
    }
    load();
  }, [slug]);

  // The browser sends only item IDs and quantities. The database decides the prices.
  async function placeOrder({ name, phone, address, note, items }) {
    const { data, error } = await supabase.rpc("place_order", {
      p_slug: slug,
      p_name: name,
      p_phone: phone,
      p_address: address,
      p_note: note,
      p_items: items,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, orderNo: data.order_no, total: data.total };
  }

  // Enquiries are written only by the submit_enquiry database function, which checks every field.
  async function sendEnquiry({ kind, name, phone, email, subject, message, preferredTime }) {
    const { error } = await supabase.rpc("submit_enquiry", {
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
    return { ok: true };
  }

  if (state.status === "loading") return <p className="p-6">Loading...</p>;
  if (state.status === "notfound") {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-slate-600">This website was not found or is not published yet.</p>
      </main>
    );
  }
  return <SiteRenderer site={state.site} products={state.products} onPlaceOrder={placeOrder} onEnquire={sendEnquiry} animated />;
}