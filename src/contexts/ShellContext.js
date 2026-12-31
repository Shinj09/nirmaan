import { createContext, useContext } from "react";
import { useOutletContext } from "react-router-dom";

/** What the dashboard gives its pages. The tab pages stay alive side by side (TabDeck), outside the router's one open page. */
export const ShellContext = createContext(/** @type {any} */ (null));

/** The open business, the person's role and more. */
export function useShell() {
  const outlet = /** @type {any} */ (useOutletContext());
  return useContext(ShellContext) ?? outlet;
}

/** False while a tab's page is only being prepared or sliding in. Apart from the rest, so a swipe does not draw whole pages again. */
export const ShownContext = createContext(true);
export const useShown = () => useContext(ShownContext);
