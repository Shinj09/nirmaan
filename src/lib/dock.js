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
