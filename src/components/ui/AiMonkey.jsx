import { useEffect, useState } from "react";

const PROP_TURN = 5000; // ms before a thinking monkey swaps its book for the computer, and back

// NIRMAAN's AI helper: an original little monkey, drawn here as one SVG and moved with CSS only.
//   idle     it blinks, and smiles now and then
//   typing   wide eyes that follow your words (look: 0 is the start of the line, 1 the end)
//   thinking it reads a book, then types on a computer
// Nothing moves for people who turned animations off; each mood still has its own face.
/** @param {{ className?: string, mood?: "idle" | "typing" | "thinking", look?: number }} props */
export default function AiMonkey({ className = "", mood = "idle", look = 0.5 }) {
  const [prop, setProp] = useState("book");
  const thinking = mood === "thinking";
  useEffect(() => {
    if (!thinking) return;
    setProp("book");
    const timer = setInterval(() => setProp((p) => (p === "book" ? "computer" : "book")), PROP_TURN);
    return () => clearInterval(timer);
  }, [thinking]);

  return (
    <svg viewBox="0 0 120 120" className={"monkey shrink-0 " + className} data-mood={mood} data-prop={thinking ? prop : "none"}
      style={/** @type {any} */ ({ "--look": (Math.min(Math.max(look, 0), 1) - 0.5) * 7 + "px" })} aria-hidden="true" focusable="false">
      <g className="monkey-head">
        <g className="monkey-ear"><circle cx="16" cy="58" r="14" fill="#8a5432" /><circle cx="17" cy="58" r="8.5" fill="#f3c49b" /></g>
        <g className="monkey-ear monkey-ear-right"><circle cx="104" cy="58" r="14" fill="#8a5432" /><circle cx="103" cy="58" r="8.5" fill="#f3c49b" /></g>
        <path d="M60 12c-4-7 3-11 8-8-4 0-4 4-2 7z" fill="#8a5432" />
        <ellipse cx="60" cy="58" rx="44" ry="46" fill="#9c6240" />
        <path d="M60 36c6-9 31-7 31 15 0 8-3 12-3 18 0 17-12 27-28 27S32 86 32 69c0-6-3-10-3-18 0-22 25-24 31-15z" fill="#fbdcb8" />
        <ellipse cx="38" cy="72" rx="6" ry="4" fill="#f59b87" opacity=".55" /><ellipse cx="82" cy="72" rx="6" ry="4" fill="#f59b87" opacity=".55" />
        <g className="monkey-brows" fill="none" stroke="#6b3f25" strokeWidth="3" strokeLinecap="round"><path d="M39 39q6-4 11 0" /><path d="M70 39q5-4 11 0" /></g>
        <g className="monkey-eyes">
          <ellipse cx="45" cy="54" rx="8.5" ry="9.5" fill="#fff" /><ellipse cx="75" cy="54" rx="8.5" ry="9.5" fill="#fff" />
          <g className="monkey-pupils">
            <circle cx="45" cy="55" r="5.4" fill="#2b1a12" /><circle cx="75" cy="55" r="5.4" fill="#2b1a12" />
            <circle cx="47" cy="52.5" r="1.9" fill="#fff" /><circle cx="77" cy="52.5" r="1.9" fill="#fff" />
          </g>
        </g>
        <ellipse cx="60" cy="68" rx="4.5" ry="2.8" fill="#8a5432" />
        <path className="monkey-smile" d="M48 78q12 10 24 0" fill="none" stroke="#6b3f25" strokeWidth="3" strokeLinecap="round" />
        <path className="monkey-grin" d="M46 76q14 3 28 0c0 15-28 15-28 0z" fill="#8f2f2f" stroke="#6b3f25" strokeWidth="2.5" strokeLinejoin="round" />
        <ellipse className="monkey-oh" cx="60" cy="81" rx="4.5" ry="5" fill="#8f2f2f" stroke="#6b3f25" strokeWidth="2" />
      </g>
      {thinking && prop === "book" && (
        <g className="monkey-prop">
          <path d="M60 88Q40 78 18 84v30q22-6 42 4 20-10 42-4V84q-22-6-42 4z" fill="#5b5bd6" />
          <path d="M60 86Q41 77 22 82v27q20-4 38 5 18-9 38-5V82q-19-5-38 4z" fill="#fffaf0" />
          <g stroke="#c9b79c" strokeWidth="2" strokeLinecap="round"><path d="M29 90q13-2 23 3M29 98q13-2 23 3M68 93q10-5 23-3M68 101q10-5 23-3" fill="none" /></g>
          <path className="monkey-page" d="M60 86q18-9 38-4v27q-20-4-38 5z" fill="#fff3da" stroke="#e5d5b8" />
          <ellipse cx="19" cy="101" rx="7" ry="8" fill="#9c6240" /><ellipse cx="101" cy="101" rx="7" ry="8" fill="#9c6240" />
        </g>
      )}
      {thinking && prop === "computer" && (
        <g className="monkey-prop">
          <rect x="29" y="80" width="62" height="34" rx="5" fill="#3b4252" /><rect x="29" y="80" width="62" height="34" rx="5" fill="none" stroke="#7dd3fc" strokeWidth="1.5" opacity=".7" />
          <circle cx="60" cy="97" r="4.5" fill="#cbd5e1" />
          <rect x="18" y="112" width="84" height="6" rx="3" fill="#94a3b8" />
          <ellipse className="monkey-hand" cx="25" cy="108" rx="8" ry="7" fill="#9c6240" /><ellipse className="monkey-hand monkey-hand-right" cx="95" cy="108" rx="8" ry="7" fill="#9c6240" />
        </g>
      )}
    </svg>
  );
}
