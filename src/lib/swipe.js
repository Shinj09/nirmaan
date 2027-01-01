/** The rules of swiping between the phone's bottom tabs. Pure, so they can be tested without a screen. */

const EDGE = 24; // the phone's own "back" swipe starts here
const LOCK = 8; // a finger always wobbles a little

/** What a moving finger is doing: still unclear, scrolling the page, or swiping. */
export function swipeKind(/** @type {number} */ dx, /** @type {number} */ dy) {
  if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return "unclear";
  return Math.abs(dx) > Math.abs(dy) * 1.5 ? "swipe" : "scroll";
}

/** How far the page moves. It follows the finger one tab far, and resists where there is no next page. */
export function pageShift(/** @type {number} */ dx, /** @type {number} */ width, /** @type {boolean} */ hasPage) {
  return hasPage ? Math.max(-width, Math.min(width, dx)) : dx * 0.25;
}

/** Whether letting go here opens the next tab: far enough, or a quick flick. Turning back cancels. Speed is in px per ms. */
export function goesOn(/** @type {number} */ dx, /** @type {number} */ speed, /** @type {number} */ width) {
  if (speed && Math.sign(speed) !== Math.sign(dx) && Math.abs(speed) > 0.2) return false;
  return Math.abs(dx) > width * 0.3 || (Math.abs(dx) > 24 && Math.abs(speed) > 0.3);
}

const NOT_TEXT = ["search", "checkbox", "radio", "button", "submit", "range", "color", "file", "hidden", "date", "time"];

/**
 * The slide after letting go. It starts at the finger's own speed and comes softly to rest, so nobody sees where the
 * finger ended and the phone took over. Speed is in px per ms.
 * @param {number} way px that are left, with direction
 * @param {number} speed
 * @param {number} width
 */
export function glide(way, speed, width) {
  const share = Math.min(1, Math.abs(way) / width);
  const along = way * speed > 0 ? Math.abs(speed) : 0; // a finger that moved the other way gives nothing
  const duration = Math.round(Math.max(180, (220 + 120 * share) / (1 + along * 0.25)));
  const slope = Math.max(0.9, Math.min(4, (along * duration) / Math.max(1, Math.abs(way))));
  return { duration, easing: `cubic-bezier(0.25, ${Math.min(1, slope * 0.25).toFixed(3)}, 0.3, 1)` };
}

/** True while leaving the page would lose something: a dialog, a field in use, typed text, or a part marked data-unsaved. */
export function hasOpenWork(/** @type {HTMLElement} */ area, /** @type {Iterable<any>} */ typed) {
  if (area.querySelector('[role="dialog"], [data-unsaved="true"]')) return true;
  const active = document.activeElement;
  if (active && area.contains(active) && active.matches("input:not([type=checkbox], [type=radio], [type=button], [type=submit]), textarea, select, [contenteditable=true]")) return true;
  for (const field of typed) if (field.isConnected && !NOT_TEXT.includes(field.type) && field.value?.trim()) return true;
  return false;
}

/** False where a sideways finger already means something else: the screen's edge, a field, a drag handle, or a part that scrolls sideways. */
export function mayStart(/** @type {Element} */ target, /** @type {number} */ x, /** @type {number} */ width, /** @type {Element} */ area) {
  if (x < EDGE || x > width - EDGE) return false;
  if (target.closest("input, textarea, select, [contenteditable=true], iframe, .touch-none, [data-no-swipe]")) return false;
  for (let el = /** @type {Element | null} */ (target); el && el !== area; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return false;
  }
  return true;
}
