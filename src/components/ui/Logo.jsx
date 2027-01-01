import { useId } from "react";
import markUrl from "../../assets/logo-mark.svg";

/** The coloured NIRMAAN OS symbol. It is always next to the name, so it has no text of its own. */
export function LogoMark({ className = "h-8" }) {
  return <img src={markUrl} alt="" width="858" height="682" className={"w-auto shrink-0 " + className} />;
}

/**
 * The words "NIRMAAN OS", drawn as shapes so no extra font is loaded. NIRMAAN takes the text
 * colour around it (white on dark, dark on light); OS keeps its orange-to-purple colours.
 * "short" shows only OS, to stand right beside the symbol where there is little room.
 */
export function LogoWords({ className = "h-4", short = false }) {
  const id = useId();
  return (
    <svg viewBox={short ? "909 34 207 117" : "33 34 1083 117"} role="img" aria-label="NIRMAAN OS" className={"w-auto shrink-0 " + className}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="930" y1="40" x2="1090" y2="150">
          <stop stopColor="#ff8a1f" />
          <stop offset=".5" stopColor="#e2606f" />
          <stop offset="1" stopColor="#8b35f0" />
        </linearGradient>
      </defs>
      {!short && <path
        fill="currentColor"
        d="M33 147V37h18l58 78V37h19v110h-18L52 69v78zM168 37h20v110h-20zM228 147V37h52c25 0 39 15 39 36 0 17-9 29-25 34l26 40h-23l-39-57h22c13 0 19-7 19-17s-6-17-19-17h-33v91zM348 147V37h18l40 56 40-56h18v110h-19V70l-33 45h-12l-33-45v77zM490 147l46-110h15l46 110h-21l-32.500-81L511 147zM614 147l46-110h15l46 110h-21l-32.500-81L635 147zM748 147V37h18l58 78V37h19v110h-18l-58-78v78z"
      />}
      <g fill="none" stroke={`url(#${id})`} strokeWidth="19">
        <ellipse cx="965" cy="92" rx="45.500" ry="47" />
        <path d="M1105 58C1097 48 1085 45 1072 45C1053 45 1042 55 1042 67C1042 81 1053 86 1072 91C1094 96 1106 103 1106 117C1106 131 1093 139 1073 139C1057 139 1045 134 1035 122" />
      </g>
    </svg>
  );
}
