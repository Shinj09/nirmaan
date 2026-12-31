/**
 * The one rhythm of NIRMAAN. Every movement takes its speed from here, so the whole app feels like one piece:
 * things arrive softly, leave quicker than they came, and what follows a finger or a tap behaves like a spring.
 * Only position, scale and opacity move: the graphics chip does those, so they stay smooth on a slow phone.
 */
export const EASE_OUT = /** @type {[number, number, number, number]} */ ([0.22, 1, 0.36, 1]);
export const EASE_IN = /** @type {[number, number, number, number]} */ ([0.4, 0, 1, 1]);

export const ENTER = { duration: 0.26, ease: EASE_OUT };
export const EXIT = { duration: 0.14, ease: EASE_IN };
/** Things that travel to a new place: the mark under a tab, the chosen menu item. */
export const TRAVEL = { type: /** @type {const} */ ("spring"), stiffness: 480, damping: 40, mass: 0.9 };

export const STEP = 0.035; // seconds between neighbours that arrive one after another
export const MAX_STEPS = 7; // later ones are simply there: nobody waits for a long list
