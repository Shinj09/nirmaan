import { useState } from "react";
import { Card } from "../ui/Card.jsx";
import Switch from "../ui/Switch.jsx";
import { MODULE_TEXT, moduleChoices } from "../../platform/moduleText.js";
import { setModule } from "../../lib/modules.js";

// The parts of NIRMAAN this business uses. Only the owner switches them, and nothing is deleted.
export default function ModulesCard({ business, role, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { switchable } = moduleChoices(business);
  const owner = role === "owner";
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
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </Card>
  );
}
