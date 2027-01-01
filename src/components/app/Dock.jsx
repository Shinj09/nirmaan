import { useRef } from "react";
import { NavLink } from "react-router-dom";
import { Store } from "lucide-react";
import { useDock } from "./useDock.js";

/** @param {{ icon: any, count?: number }} props */
function Tile({ icon: Icon, count = 0 }) {
  return (
    <span className="dock-tile">
      <Icon className="h-[46%] w-[46%]" aria-hidden="true" />
      {count > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 text-center text-[11px] font-semibold leading-5 text-white" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
    </span>
  );
}

/**
 * The menu as a floating bar at the bottom of a computer's screen, for people who chose the Dock in Customise.
 * Settings is always the last icon; Customise and Log out are at the bottom of that page.
 * @param {{ groups: import("./nav.js").NavGroup[], badges: Record<string, number>, businessName?: string, manyBusinesses?: boolean, onFindBusiness: () => void }} props
 */
export default function Dock({ groups, badges, businessName = "", manyBusinesses = false, onFindBusiness }) {
  const bar = useRef(/** @type {HTMLDivElement | null} */ (null));
  const plate = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const tip = useRef(/** @type {HTMLSpanElement | null} */ (null));
  useDock(bar, plate, tip);
  const shown = groups.filter((g) => g.items.length);
  const count = shown.reduce((n, g) => n + g.items.length, 0) + (manyBusinesses ? 1 : 0);
  const switchName = "Switch business (now " + businessName + ")";
  return (
    <nav aria-label="Main" className="desk-dock light-zone" style={/** @type {any} */ ({ "--dock-count": count })}>
      <div ref={bar} className="desk-dock-bar">
        <span ref={plate} className="desk-dock-plate glass-dark" aria-hidden="true" />
        {shown.map((group, i) => (
          <div key={group.label ?? "top"} className="contents">
            {i > 0 && <span data-dock-gap="" className="desk-dock-gap" aria-hidden="true" />}
            {i === shown.length - 1 && manyBusinesses && (
              <button type="button" onClick={onFindBusiness} data-dock-name={switchName} aria-label={switchName} className="desk-dock-item">
                <Tile icon={Store} />
              </button>
            )}
            {group.items.map((item) => {
              const fresh = item.badge ? badges[item.badge] || 0 : 0;
              return (
                <NavLink key={item.to} to={item.to} end={item.to === "/dashboard"} data-dock-name={item.label}
                  aria-label={item.label + (fresh ? `, ${fresh} new` : "")} className="desk-dock-item">
                  <Tile icon={item.icon} count={fresh} />
                </NavLink>
              );
            })}
          </div>
        ))}
        <span ref={tip} className="desk-dock-tip" aria-hidden="true" />
      </div>
    </nav>
  );
}
