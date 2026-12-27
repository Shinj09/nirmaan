import { useState } from "react";
import { LocateFixed } from "lucide-react";
import { directionsTo, normalizeMap } from "../../templates/mapLink.js";

// The exact place on Google Maps: paste a link, or stand in the shop and use this phone's location.
export default function MapField({ value, onChange, inputCls }) {
  const [text, setText] = useState(value);
  const [note, setNote] = useState("");

  function type(raw) {
    setText(raw);
    const link = normalizeMap(raw);
    setNote(raw.trim() && !link ? "This is not a Google Maps link yet." : "");
    onChange(link);
  }

  function here() {
    if (!navigator.geolocation) return setNote("This device cannot share its location. Paste a link instead.");
    setNote("Finding this place...");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const link = directionsTo(coords.latitude, coords.longitude);
        setText(link);
        onChange(link);
        const metres = Math.round(coords.accuracy);
        setNote(metres > 50 ? `Saved, but only exact to about ${metres} metres. Try again on a phone, or paste a link.` : `Saved, exact to about ${metres} metres. Open it to check.`);
      },
      () => setNote("Could not get the location. Allow location for this website, or paste a link."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Exact place on Google Maps</span>
        <input className={inputCls} maxLength={600} value={text} onChange={(e) => type(e.target.value)} placeholder="Paste the link from Google Maps (Share, Copy link)" />
      </label>
      <div className="flex flex-wrap items-center gap-x-4 text-sm">
        <button type="button" onClick={here} className="inline-flex min-h-11 items-center gap-1.5 underline"><LocateFixed className="h-4 w-4" aria-hidden="true" /> I am at the business now: use this place</button>
        {value && <a href={value} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">Check it on the map</a>}
      </div>
      {note && <p role="status" className="text-xs text-slate-600">{note}</p>}
      <p className="text-xs text-slate-500">Visitors get a "Get directions" button. Leave it empty to hide the button.</p>
    </div>
  );
}
