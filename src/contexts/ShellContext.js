import { createContext, useContext, useSyncExternalStore } from "react";
import { useOutletContext } from "react-router-dom";
import { createShown } from "../lib/shown.js";

/** What the dashboard gives its pages. The tab pages stay alive side by side (TabDeck), outside the router's one open page. */
export const ShellContext = createContext(/** @type {any} */ (null));

/** The open business, the person's role and more. */
export function useShell() {
  const outlet = /** @type {any} */ (useOutletContext());
  return useContext(ShellContext) ?? outlet;
}

/** Whether this page is on the screen or waits beside it. A page outside the tabs is always shown. */
export const ShownContext = createContext(createShown(true));

/** True while the page is on the screen. The component is drawn again when that changes. */
export function useShown() {
  const shown = useContext(ShownContext);
  return useSyncExternalStore(shown.subscribe, shown.get);
}

/** For effects that read from the server: see whileShown in lib/shown.js. Never changes, and draws nothing again. */
export const useWhileShown = () => useContext(ShownContext).whileShown;
