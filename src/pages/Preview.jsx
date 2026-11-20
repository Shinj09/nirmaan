import { useState } from "react";
import { Link } from "react-router-dom";
import { validateSite } from "../templates/schema.js";
import { sampleRestaurant } from "../templates/sampleRestaurant.js";
import SiteRenderer from "../components/builder/SiteRenderer.jsx";

export default function Preview() {
  const [mode, setMode] = useState("desktop");

  // Every website must pass validation before it is drawn.
  const result = validateSite(sampleRestaurant);

  return (
    <main className="min-h-screen bg-slate-200 p-4">
      <div className="max-w-5xl mx-auto space-y-4">
        <header className="flex items-center justify-between">
          <Link to="/dashboard" className="text-sm underline">&larr; Back to dashboard</Link>
          <div className="flex gap-2">
            <button
              onClick={() => setMode("desktop")}
              className={"px-3 py-1 rounded-md text-sm border " + (mode === "desktop" ? "bg-slate-900 text-white" : "bg-white")}
            >
              Desktop
            </button>
            <button
              onClick={() => setMode("mobile")}
              className={"px-3 py-1 rounded-md text-sm border " + (mode === "mobile" ? "bg-slate-900 text-white" : "bg-white")}
            >
              Mobile
            </button>
          </div>
        </header>

        {!result.ok ? (
          <div className="bg-white border border-red-300 rounded-xl p-6">
            <h2 className="font-semibold text-red-700">This website data is not valid:</h2>
            <ul className="list-disc ml-5 mt-2 text-sm text-red-700">
              {result.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          </div>
        ) : (
          <div
            className="mx-auto bg-white shadow-lg overflow-hidden transition-all"
            style={{ maxWidth: mode === "mobile" ? "390px" : "100%" }}
          >
            <SiteRenderer site={result.data} />
          </div>
        )}
      </div>
    </main>
  );
}