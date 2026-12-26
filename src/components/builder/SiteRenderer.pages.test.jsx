import { render, screen, within, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import SiteRenderer from "./SiteRenderer.jsx";
import { validateSite } from "../../templates/schema.js";
import { LAYOUT_OPTIONS } from "../../templates/siteLayout.js";

const products = [{ id: "p1", name: "Red kurta", price: 2400, category: "Women", in_stock: true }];

/** @param {any} [theme] */
function shop(theme = {}) {
  const r = validateSite({
    industry: "store",
    brand: { name: "Maya Boutique" },
    theme: { primaryColor: "#6b1d3a", accentColor: "#f4a7b9", fontStyle: "classic", ...theme },
    seo: { title: "Maya", description: "" },
    contact: { phone: "9812345678", address: "Patan" },
    pages: [{ slug: "shop", title: "Shop" }, { slug: "contact", title: "Contact" }, { slug: "team", title: "Team" }],
    sections: [
      { type: "hero", heading: "Kurtas made for you", buttonText: "Visit us", buttonLink: "#contact" },
      { type: "categoryTiles", heading: "Browse by category" },
      { type: "productGrid", heading: "Our Products", page: "shop" },
      { type: "contact", heading: "Find us", page: "contact" },
      { type: "team", heading: "People", members: [], page: "team" },
    ],
  });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.data;
}
const menu = () => within(screen.getByRole("navigation", { name: "Main" }));

describe("a website with several pages", () => {
  it("draws one page at a time and leaves empty pages out of the menu", () => {
    render(<SiteRenderer site={shop()} products={products} />);
    expect(menu().getAllByRole("link").map((a) => a.textContent)).toEqual(["Home", "Shop", "Contact"]);
    expect(menu().getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByText("Red kurta")).toBeNull();
    fireEvent.click(menu().getByRole("link", { name: "Shop" }));
    expect(screen.getByText("Red kurta")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Shop" })).toBeInTheDocument();
    expect(screen.queryByText("Kurtas made for you")).toBeNull();
  });

  it("sends a button to the page that has the section it points to", () => {
    render(<SiteRenderer site={shop()} products={products} />);
    fireEvent.click(screen.getByRole("link", { name: "Visit us" }));
    expect(screen.getByRole("heading", { name: "Find us" })).toBeInTheDocument();
  });

  it("a category tile opens the shop page with that category picked", () => {
    render(<SiteRenderer site={shop()} products={[...products, { id: "p2", name: "Blue shirt", price: 900, category: "Men", in_stock: true }]} />);
    fireEvent.click(screen.getByRole("link", { name: /Women/ }));
    expect(screen.getByText("Red kurta")).toBeInTheDocument();
    expect(screen.queryByText("Blue shirt")).toBeNull();
  });

  it("gives pages real addresses and keeps the cart from page to page", () => {
    const seen = [];
    function Page() {
      const { page = "" } = useParams();
      const navigate = useNavigate();
      return (
        <SiteRenderer site={shop()} products={products} page={page} basePath="/s/maya" onPlaceOrder={vi.fn()}
          onPage={(slug, spot) => { seen.push(slug + spot); navigate("/s/maya" + (slug ? "/" + slug : "") + spot); }} />
      );
    }
    render(<MemoryRouter initialEntries={["/s/maya/shop"]}><Routes><Route path="/s/:slug/:page?" element={<Page />} /></Routes></MemoryRouter>);
    expect(menu().getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/s/maya/contact");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(menu().getByRole("link", { name: "Home" }));
    expect(screen.getByRole("link", { name: "Visit us" })).toHaveAttribute("href", "/s/maya/contact#contact");
    fireEvent.click(screen.getByRole("link", { name: "Visit us" }));
    expect(seen).toEqual(["", "contact#contact"]);
    expect(screen.getByRole("button", { name: /View cart/ })).toBeInTheDocument();
  });

  it("scrolls to the linked section and survives browsers whose scroll command returns a promise", () => {
    const scroll = vi.fn(() => Promise.resolve());
    const proto = /** @type {any} */ (Element.prototype);
    const before = proto.scrollIntoView;
    proto.scrollIntoView = scroll;
    try {
      const { rerender, unmount } = render(<SiteRenderer site={shop()} products={products} page="contact" anchor="#contact" onPage={() => {}} />);
      expect(scroll).toHaveBeenCalledTimes(1);
      rerender(<SiteRenderer site={shop()} products={products} page="" anchor="" onPage={() => {}} />);
      expect(screen.getByText("Kurtas made for you")).toBeInTheDocument();
      unmount();
    } finally {
      proto.scrollIntoView = before;
    }
  });

  it("leaves a click that opens a new tab to the browser", () => {
    const onPage = vi.fn();
    render(<SiteRenderer site={shop()} products={products} page="" basePath="/s/maya" onPage={onPage} />);
    fireEvent.click(menu().getByRole("link", { name: "Shop" }), { ctrlKey: true });
    expect(onPage).not.toHaveBeenCalled();
  });

  it("opens the menu with a button on phones", () => {
    render(<SiteRenderer site={shop()} products={products} />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
  });
});

describe("design choices", () => {
  it("draws every choice without losing the words or the button", () => {
    for (const { key, options } of LAYOUT_OPTIONS) {
      for (const [id] of options) {
        const { unmount } = render(<SiteRenderer site={shop({ [key]: id })} products={products} />);
        expect(screen.getByRole("heading", { level: 1, name: "Kurtas made for you" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Visit us" })).toBeInTheDocument();
        unmount();
      }
    }
  });
});
