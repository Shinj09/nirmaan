import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { brokenPromises, excerpt, switchedOff } from "../../platform/sitePromises.js";
import { Card } from "../ui/Card.jsx";
import Switch from "../ui/Switch.jsx";
import { MODULE_TEXT, moduleChoices } from "../../platform/moduleText.js";
import { setModule } from "../../lib/modules.js";
import { botGap } from "../../lib/botGap.js";
import { hasModule } from "../../platform/registry.js";

// The parts of NIRMAAN this business uses. Only the owner switches them, and nothing is deleted.
export default function ModulesCard({ business, role, onChanged, published = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { switchable } = moduleChoices(business);
  const owner = role === "owner";
  const off = switchedOff(business).join(" ");
  const [promised, setPromised] = useState(/** @type {ReturnType<typeof brokenPromises>} */ ([]));

  // The owner's website keeps its words when something is switched off, so say which ones no longer fit.
  useEffect(() => {
    let cancelled = false;
    setPromised([]);
    if (off) {
      supabase.from("websites").select("config").eq("business_id", business.id).maybeSingle()
        .then(({ data }) => !cancelled && setPromised(brokenPromises(data?.config, off.split(" "))));
    }
    return () => {
      cancelled = true;
    };
  }, [business.id, off]);

  // A bot that is on but not on the website would look broken, so say what is missing.
  const [gap, setGap] = useState(/** @type {Awaited<ReturnType<typeof botGap>>} */ (null));
  useEffect(() => {
    let cancelled = false;
    setGap(null);
    if (hasModule(business, "commerce.bot")) botGap(business).then((g) => !cancelled && setGap(g));
    return () => {
      cancelled = true;
    };
  }, [business, published]);

  if (switchable.length === 0) return null;

  async function change(id, on) {
    setBusy(true);
    setError("");
    const problem = await setModule(business.id, id, on);
    if (!problem) await onChanged();
    setBusy(false);
    setError(problem);
  }

  return (
    <Card>
      <h2 className="font-semibold">What you use</h2>
      <p className="mt-1 text-sm text-slate-600">
        Switch off what you do not need. Nothing is deleted: switch it on again and everything is back.{owner ? "" : " Only the owner can change this."}
      </p>
      <div className="mt-3 divide-y divide-sage-200">
        {switchable.map(({ id, on }) => (
          <Switch key={id} on={on} disabled={busy || !owner} onChange={(next) => change(id, next)}
            label={MODULE_TEXT[id].name} text={on ? MODULE_TEXT[id].text : MODULE_TEXT[id].off} />
        ))}
      </div>
      {gap && (
        <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">
          <b className="font-medium">Visitors do not see the chat bot yet.</b> {gap.text}{" "}
          {gap.to && <Link to={gap.to} className="font-semibold underline">{gap.link}</Link>}
        </p>
      )}
      {promised.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">
          <p className="font-medium">Your website still promises something you switched off:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {promised.map((p) => <li key={p.text}>&quot;{excerpt(p.text)}&quot; ({p.name})</li>)}
          </ul>
          <Link to="/editor" className="mt-2 inline-block font-semibold underline">Change the words in the editor</Link>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </Card>
  );
}
