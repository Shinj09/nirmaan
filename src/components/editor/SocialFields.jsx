import { useState } from "react";
import { SOCIAL_SITES, normalizeSocial } from "../../templates/social.js";

// Facebook, Instagram and TikTok fields. Owners can type "@myshop" or paste a link; when they
// leave the field it becomes a full link, or shows a message if it is not a link to that site.
function SocialField({ kind, value, onChange, inputCls }) {
  const [text, setText] = useState(value || "");
  const [problem, setProblem] = useState("");
  const site = SOCIAL_SITES[kind];

  function commit() {
    if (!text.trim()) {
      setProblem("");
      return onChange("");
    }
    const url = normalizeSocial(kind, text);
    if (!url) return setProblem("This does not look like a " + site.label + " page. Paste the link from your " + site.label + " profile.");
    setProblem("");
    setText(url);
    onChange(url);
  }

  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium text-slate-700">{site.label}</span>
      <input
        className={inputCls + (problem ? " !border-red-500" : "")}
        value={text}
        maxLength={200}
        placeholder={kind === "facebook" ? "facebook.com/yourpage" : "@yourname"}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        aria-invalid={problem ? true : undefined}
      />
      {problem && <span className="block text-xs text-red-600">{problem}</span>}
    </label>
  );
}

export default function SocialFields({ contact, onChange, inputCls }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {Object.keys(SOCIAL_SITES).map((kind) => (
        <SocialField key={kind} kind={kind} value={contact[kind]} onChange={(v) => onChange(kind, v)} inputCls={inputCls} />
      ))}
    </div>
  );
}
