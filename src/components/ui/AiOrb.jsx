// NIRMAAN's AI mark: a calm pearl orb, like the assistants on phones.
// At rest it is still and quiet. While the AI works (busy) a soft circle of light breathes around
// it and gentle rings ripple outwards, like the glow on an iPhone. Only opacity and transform
// animate, so it stays smooth on cheap phones. The tint follows the dashboard theme colour.
// still: kept for older callers; a still orb is simply the resting state.
/** @param {{ className?: string, busy?: boolean, still?: boolean }} props */
export default function AiOrb({ className = "", busy = false }) {
  return (
    <span className={"ai-orb relative inline-block shrink-0 " + className} data-busy={busy} aria-hidden="true">
      {/* The light around the orb (shown only while busy). */}
      <span className="ai-orb-glow absolute -inset-[35%] rounded-full" />
      <span className="ai-orb-ripple absolute inset-0 rounded-full" />
      <span className="ai-orb-ripple ai-orb-ripple-late absolute inset-0 rounded-full" />
      {/* The pearl itself, with a small highlight. */}
      <span className="ai-orb-pearl absolute inset-0 rounded-full" />
      <span className="ai-orb-shine absolute left-[22%] top-[12%] h-[34%] w-[46%] rounded-full" />
    </span>
  );
}
