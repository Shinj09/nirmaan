import { createContext } from "react";

// The website's pages ([{ slug, title }], Home first), so a link picker deep inside a section can offer them.
export const SitePagesContext = createContext(/** @type {{ slug: string, title: string }[]} */ ([]));
