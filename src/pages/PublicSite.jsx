import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { validateSite } from "../templates/schema.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";

export default function PublicSite() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: "loading", site: null });

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase.rpc("get_public_site", { p_slug: slug });
      if (error || !data) return setState({ status: "notfound", site: null });
      const result = validateSite(data); // validate again before drawing
      if (!result.ok) return setState({ status: "notfound", site: null });
      document.title = result.data.seo.title || result.data.brand.name;
      setState({ status: "ok", site: result.data });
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
  return <SiteRenderer site={state.site} />;
}