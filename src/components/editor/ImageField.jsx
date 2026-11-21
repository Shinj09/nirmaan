import { useState } from "react";
import { uploadBusinessImage, validateImageFile } from "../../utils/imageUpload.js";

// Upload one photo. Shows a thumbnail when a value exists.
// For an "add another photo" button, pass value="" and add the new url in onChange.
export default function ImageField({ label, businessId, value, onChange, maxSize = 1200 }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    try {
      const { url } = await uploadBusinessImage(businessId, file, maxSize);
      onChange(url);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      {label && <span className="block text-sm font-medium">{label}</span>}
      {value && value.startsWith("https://") && (
        <div className="flex items-center gap-3">
          <img src={value} alt="" className="h-16 w-24 rounded-md object-cover border" />
          <button type="button" onClick={() => onChange("")} className="text-sm underline text-red-600">
            Remove photo
          </button>
        </div>
      )}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFile}
        disabled={busy}
        className="text-sm"
      />
      {busy && <p className="text-xs text-slate-500">Uploading...</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}