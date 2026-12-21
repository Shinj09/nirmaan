import { useId } from "react";

// NIRMAAN's AI mark (same design as Shift AI): a glass bubble with thin light rings drifting
// round it and an "AI" sign in the middle. Only transforms animate, so it is cheap to draw.
// busy: the rings turn faster (while the AI is thinking). still: the rings stop.
export default function AiOrb({ className = "", busy = false, still = false }) {
  const id = useId().replace(/:/g, "");
  const ring = id + "-ring";
  const ringAlt = id + "-ring-alt";
  const sign = id + "-sign";
  const light = id + "-light";
  const halo = id + "-halo";
  const blur = id + "-blur";
  const speed = busy ? 0.35 : 1;
  /** @returns {import("react").CSSProperties} */
  const spin = (seconds, reverse = false) => ({
    transformOrigin: "50px 50px",
    transformBox: /** @type {const} */ ("view-box"),
    animation: "ai-ring " + seconds * speed + "s linear infinite" + (reverse ? " reverse" : ""),
    animationPlayState: still ? "paused" : "running",
  });

  return (
    <span className={"relative inline-block shrink-0 " + className} aria-hidden="true">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={ring} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5ee7ff" />
            <stop offset="0.5" stopColor="#8b7bff" />
            <stop offset="1" stopColor="#ff5fd2" />
          </linearGradient>
          <linearGradient id={ringAlt} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff8ae2" />
            <stop offset="1" stopColor="#7ad8ff" />
          </linearGradient>
          <linearGradient id={sign} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e040fb" />
            <stop offset="1" stopColor="#38bdf8" />
          </linearGradient>
          <radialGradient id={light} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.72" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="0.9" stopColor="#e8f6ff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#f6d9ff" stopOpacity="0.85" />
          </radialGradient>
          <linearGradient id={halo} x1="0" y1="0.5" x2="1" y2="0.5">
            <stop offset="0" stopColor="#ff5fd2" />
            <stop offset="0.5" stopColor="#a78bfa" stopOpacity="0.4" />
            <stop offset="1" stopColor="#5ee7ff" />
          </linearGradient>
          <filter id={blur} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        {/* Soft coloured light behind the bubble. It stays still: turning a blurred layer is expensive. */}
        <circle cx="50" cy="50" r="46" fill={"url(#" + halo + ")"} filter={"url(#" + blur + ")"} opacity="0.7" />
        <circle cx="50" cy="50" r="41" fill={"url(#" + light + ")"} />

        {/* Thin rings, each a little off-centre, so the edge shimmers like a soap bubble. */}
        <g style={spin(9)}>
          <ellipse cx="53" cy="48" rx="43" ry="41" fill="none" stroke={"url(#" + ring + ")"} strokeWidth="0.9" opacity="0.85" />
        </g>
        <g style={spin(12, true)}>
          <ellipse cx="46.5" cy="52" rx="42" ry="44" fill="none" stroke={"url(#" + ringAlt + ")"} strokeWidth="0.8" opacity="0.75" />
        </g>
        <g style={spin(17)}>
          <ellipse cx="51" cy="54" rx="45" ry="41" fill="none" stroke={"url(#" + ring + ")"} strokeWidth="0.6" opacity="0.6" />
        </g>
        <g style={spin(7, true)}>
          <ellipse cx="50" cy="50" rx="41.5" ry="42.5" fill="none" stroke={"url(#" + ringAlt + ")"} strokeWidth="1.4" opacity="0.5" />
        </g>

        <path d="M35 63 L49 38 M62 38 L62 63" stroke={"url(#" + sign + ")"} strokeLinecap="round" strokeWidth="7.5" fill="none" />
      </svg>
    </span>
  );
}
