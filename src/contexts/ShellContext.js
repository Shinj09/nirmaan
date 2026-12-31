import { createContext, useContext } from "react";
import { useOutletContext } from "react-router-dom";

/** What the dashboard gives its pages. The tab pages stay alive side by side (TabDeck), outside the router's one open page. */
export const ShellContext = createContext(/** @type {any} */ (null));

/** The open business, the person's role and more. "shown" is false while a tab's page is only being prepared. */
export function useShell() {
  const outlet = /** @type {any} */ (useOutletContext());
  return useContext(ShellContext) ?? outlet;
}
