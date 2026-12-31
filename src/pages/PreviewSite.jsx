import PageLoading from "../components/common/PageLoading.jsx";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { publicRpc } from "../lib/publicApi.js";
import { validateSite } from "../templates/schema.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";

// A private preview link (/preview/<code>): the owner's saved draft, before it is published.
// Forms and ordering are switched off, so a preview never sends anything to the business.
export default function PreviewSite() {
  const { token } = useParams();
  const [state, setState] = useState({ status: "loading", site: null, products: [] });

  // Keep previews out of search engines.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let live = true;
    publicRpc("get_preview_site", { p_token: token }).then(({ data, error }) => {
      if (!live) return;
      const result = !error && data?.site ? validateSite(data.site) : null;
      if (!result?.ok) return setState({ status: "notfound", site: null, products: [] });
      document.title = "Preview: " + (result.data.seo.title || result.data.brand.name);
      setState({ status: "ok", site: result.data, products: Array.isArray(data.products) ? data.products : [] });
    });
    return () => {
      live = false;
    };
  }, [token]);

  if (state.status === "loading") return <PageLoading />;
  if (state.status === "notfound") {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="max-w-md text-center text-slate-600">This preview link does not work. The owner may have switched it off or made a new one.</p>
      </main>
    );
  }
  return (
    <>
      <p className="bg-amber-300 px-4 py-2 text-center text-sm font-semibold text-slate-900">
        Preview of a draft. It is not published yet, and forms and ordering are switched off.
      </p>
      <SiteRenderer site={state.site} products={state.products} />
    </>
  );
}
