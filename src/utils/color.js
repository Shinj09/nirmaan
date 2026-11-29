// Small colour helpers so text is always readable, whatever brand colour a business picks.

export function hexToRgb(hex) {
  let h = (hex || "").replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function toHex({ r, g, b }) {
  const p = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return "#" + p(r) + p(g) + p(b);
}

export function luminance(rgb) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
}

// WCAG contrast ratio between two hex colours (1 = none, 21 = black on white).
export function contrast(a, b) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return 1;
  const l1 = luminance(ra);
  const l2 = luminance(rb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// White or near-black, whichever is easier to read on this background.
export function readableOn(bg) {
  const dark = "#0a2724";
  return contrast("#ffffff", bg) >= contrast(dark, bg) ? "#ffffff" : dark;
}

// Returns the colour itself if it is readable on the background, otherwise a darker (or lighter) version of it.
export function ensureContrast(fg, bg, min = 4.5) {
  const rgb = hexToRgb(fg);
  const back = hexToRgb(bg);
  if (!rgb || !back) return fg;
  if (contrast(fg, bg) >= min) return fg;
  const target = luminance(back) > 0.4 ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const mixed = toHex({
      r: rgb.r + (target.r - rgb.r) * t,
      g: rgb.g + (target.g - rgb.g) * t,
      b: rgb.b + (target.b - rgb.b) * t,
    });
    if (contrast(mixed, bg) >= min) return mixed;
  }
  return toHex(target);
}