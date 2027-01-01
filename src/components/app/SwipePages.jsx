import TabDeck from "./TabDeck.jsx";
import { useSwipeTabs } from "./useSwipeTabs.js";

/**
 * The part of the screen that a sideways finger moves. It moves the pages by itself, so the rest of the dashboard is not
 * drawn again for it. "children" is the open page when that is not one of the tabs.
 * @param {{ pages: Record<string, any>, paths: string[], index: number, path: string, moreOpen: boolean, marker: any, context: any, onGo: (index: number) => void, onMore: () => void, children: any }} props
 */
export default function SwipePages({ pages, paths, index, path, moreOpen, marker, context, onGo, onMore, children }) {
  const { areaRef, next, rest, isBusy } = useSwipeTabs({ paths, index, path, moreOpen, marker, onGo, onMore });
  return (
    // On a tab's page, sideways fingers belong to the swipe; scrolling and zooming stay with the browser.
    <div ref={areaRef} className={"app-content relative" + (index >= 0 ? " swipe-area" : "")}>
      <TabDeck pages={pages} tabs={paths} path={path} next={next === null ? null : paths[next]} context={context} onPlaced={rest} isBusy={isBusy} />
      {index >= 0 && <span data-seam="" aria-hidden="true" className="glass-seam lg:hidden" />}
      {children}
    </div>
  );
}
