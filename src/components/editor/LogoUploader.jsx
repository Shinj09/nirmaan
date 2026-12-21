import { useState } from "react";
import { uploadBusinessImage, validateImageFile } from "../../utils/imageUpload.js";

export default function LogoUploader({ businessId, value, onChange }) {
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
      const { url } = await uploadBusinessImage(businessId, file, 400);
      onChange(url);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      {value && value.startsWith("https://") && (
        <div className="flex items-center gap-3">
          <img src={value} alt="Logo" className="h-14 w-14 rounded-md object-contain border bg-white" />
          <button type="button" onClick={() => onChange("")} className="text-sm underline text-red-600">
            Remove logo
          </button>
        </div>
      )}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFile}
        disabled={busy}
        className="block w-full text-sm text-slate-600 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-slate-300 file:bg-sage-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-900 hover:file:bg-sage-200"
      />
      {busy && <p className="text-xs text-slate-500">Uploading...</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-xs text-slate-500">Square images work best. Click Save in the editor to keep the change.</p>
    </div>
  );
}