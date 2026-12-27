import AiMonkey from "./AiMonkey.jsx";

// The AI's mark in the builder: the same monkey as the AI button.
// still: kept for older callers; the resting monkey only blinks.
/** @param {{ className?: string, busy?: boolean, still?: boolean, typing?: boolean, look?: number }} props */
export default function AiOrb({ className = "", busy = false, typing = false, look }) {
  return <AiMonkey className={className} mood={busy ? "thinking" : typing ? "typing" : "idle"} look={look} />;
}
