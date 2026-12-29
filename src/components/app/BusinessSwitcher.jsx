import { businessAddress } from "../../lib/workspace.js";
import { ROLE_TEXT } from "../../lib/team.js";

/** Shown only to people who belong to several businesses. A plain select: works with keyboard, phone and screen reader. */
export default function BusinessSwitcher({ business, memberships }) {
  if (!business || memberships.length < 2) return null;
  return (
    <label className="block px-4 pb-4">
      <span className="mb-1.5 block px-1 text-[11px] font-semibold uppercase tracking-widest text-sage-300/80">Open business</span>
      <select
        // The page reloads with the new business, so the choice always shows what is really open.
        value={business.id}
        onChange={(e) => window.location.assign(businessAddress(e.target.value))}
        className="min-h-11 w-full truncate rounded-xl border border-white/15 bg-forest-800 px-3 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-amber-500"
      >
        {memberships.map((m) => (
          <option key={m.businesses.id} value={m.businesses.id} className="bg-forest-900 text-white">
            {m.businesses.name} ({ROLE_TEXT[m.role]?.name ?? m.role})
          </option>
        ))}
      </select>
    </label>
  );
}
