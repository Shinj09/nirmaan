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

  if (state.status === "loading") return <p className="p-6">Loading...</p>;
  if (state.status === "notfound") {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-slate-600">This website was not found or is not published yet.</p>
      </main>
    );
  }
  return <SiteRenderer site={state.site} products={state.products} />;
}