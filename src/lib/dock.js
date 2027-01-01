/** The sums behind the bottom bar that grows under a held finger, like the Dock on a Mac. Pure, so they can be tested. */

const REACH = 1.9; // how many icons away the finger is still felt
const AWAY = 110; // px above the bar: letting go there opens nothing

/** How much icon i grows, 0 to 1, when the finger is at "col" (2.5 is the middle of the third icon). */
export function nearness(/** @type {number} */ col, /** @type {number} */ i) {
  const far = Math.abs(col - (i + 0.5));
  return far >= REACH ? 0 : Math.cos(((far / REACH) * Math.PI) / 2) ** 2;
}

/** The icon under the finger, or -1 when the finger has left the bar upwards. */
export function iconAt(/** @type {number} */ x, /** @type {number} */ y, /** @type {{ left: number, top: number, width: number }} */ bar, /** @type {number} */ count) {
  if (y < bar.top - AWAY) return -1;
  return Math.max(0, Math.min(count - 1, Math.floor(((x - bar.left) / bar.width) * count)));
}

const GROW = 0.65; // the icon under the mouse becomes this much bigger
const SPREAD = 2.6; // how many icons away the mouse is still felt

/**
 * The Dock on a computer: how big every part is, and how far it moves aside to make room for the others.
 * The place under the mouse stays under the mouse; what is left of it moves left, what is right of it moves right.
 * @param {{ left: number, width: number, grows: boolean }[]} parts where they are at rest, from left to right
 * @param {number} x the mouse, measured like "left"
 * @param {number} [grow] 0 keeps every icon still
 * @returns {{ places: { shift: number, scale: number }[], left: number, right: number, nearest: number }} left and right: how far the bar widens
 */
export function dockLayout(parts, x, grow = GROW) {
  const size = parts.find((p) => p.grows)?.width || 1;
  let before = 0; // extra width of everything so far
  let under = 0; // the part of it that lies left of the mouse
  let nearest = -1;
  const middles = parts.map((p) => p.left + p.width / 2);
  const places = parts.map((p, i) => {
    const far = Math.abs(x - middles[i]) / (size * SPREAD);
    const scale = p.grows && far < 1 ? 1 + grow * Math.cos((far * Math.PI) / 2) ** 2 : 1;
    const extra = p.width * (scale - 1);
    const place = { shift: before + extra / 2, scale };
    under += extra * Math.min(1, Math.max(0, (x - p.left) / p.width));
    before += extra;
    if (p.grows && (nearest < 0 || Math.abs(x - middles[i]) < Math.abs(x - middles[nearest]))) nearest = i;
    return place;
  });
  for (const place of places) place.shift -= under;
  return { places, left: under, right: before - under, nearest };
}
