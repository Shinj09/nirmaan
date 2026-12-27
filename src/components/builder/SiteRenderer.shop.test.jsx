import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SiteRenderer from "./SiteRenderer.jsx";
import { validateSite } from "../../templates/schema.js";
import { sampleRestaurant } from "../../templates/sampleRestaurant.js";

// Photos the website is allowed to draw: our own storage (whatever the project address is in this run).
const PHOTO = (name) => (import.meta.env.VITE_SUPABASE_URL || "") + "/storage/v1/object/public/business-media/b1/" + name + ".webp";

function siteWith(sections) {
  const result = validateSite({ ...structuredClone(sampleRestaurant), sections });
  if (!result.ok) throw new Error("fixture is invalid: " + result.errors.join(", "));
  return result.data;
}

// Test items only. The third is shaped like a row from a server without the shop update (no new keys).
const ITEMS = [
  {
    id: "p1", name: "Steam Momo", price: 150, compare_at_price: 200, category: "Momo", description: "",
    brand: "", badge: "bestseller", in_stock: true, image_url: PHOTO("m1"), gallery: [PHOTO("m2")],
  },
  {
    id: "p2", name: "Mango Juice", price: 120, compare_at_price: null, category: "Drinks", description: "Fresh",
    brand: "Real", badge: "", in_stock: false, image_url: null, gallery: [],
  },
  { id: "p3", name: "Lassi", price: 90, category: "Drinks", description: "" },
];
const placeOrder = async () => ({ ok: true });

describe("SiteRenderer shop items", () => {
  it("keeps a sold-out item on the page, greyed, with no Add button", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }])} products={ITEMS} onPlaceOrder={placeOrder} />);
    expect(screen.getByText("Mango Juice")).toBeInTheDocument();
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    // Steam Momo and Lassi can be added; Mango Juice cannot.
    expect(screen.getAllByRole("button", { name: "Add" })).toHaveLength(2);
  });

  it("shows the was-price crossed out, the percent off, the badge and the brand", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }])} products={ITEMS} />);
    const was = screen.getByText("Rs. 200");
    expect(was).toHaveClass("line-through");
    expect(was.textContent).toBe("Was Rs. 200"); // screen readers hear "Was"
    expect(screen.getByText("25% off")).toBeInTheDocument();
    expect(screen.getByText("Best seller")).toBeInTheDocument();
    expect(screen.getByText("Real")).toBeInTheDocument();
  });

  it("switches the main photo with the small photo buttons", () => {
    const { container } = render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }])} products={ITEMS} />);
    const main = () => container.querySelector('img[alt="Steam Momo"]');
    expect(main()).toHaveAttribute("src", PHOTO("m1"));
    fireEvent.click(screen.getByRole("button", { name: "Photo 2 of Steam Momo" }));
    expect(main()).toHaveAttribute("src", PHOTO("m2"));
    expect(screen.getByRole("button", { name: "Photo 2 of Steam Momo" })).toHaveAttribute("aria-pressed", "true");
  });

  // The cart's own sold-out guard cannot be reached by tapping (there is no button); the database refuses too (pgTAP 17).
  it("adds an item that is in stock to the cart", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }])} products={ITEMS} onPlaceOrder={placeOrder} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]);
    expect(screen.getByRole("button", { name: /View cart/ })).toHaveTextContent("1 item");
  });
});

describe("SiteRenderer item list with search", () => {
  const grid = (extra = {}) => ({ type: "productGrid", heading: "Shop all", ...extra });

  it("draws the items in the item-list section only, never a second list", () => {
    const { container } = render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, grid()])} products={ITEMS} />);
    expect(container.querySelectorAll("#menu")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Shop all" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Our Menu" })).toBeNull();
  });

  it("finds items by name or brand, and offers a way back when nothing matches", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, grid()])} products={ITEMS} />);
    const box = screen.getByRole("searchbox", { name: "Search Shop all" });
    fireEvent.change(box, { target: { value: "juice" } });
    expect(screen.getByText("Mango Juice")).toBeInTheDocument();
    expect(screen.queryByText("Steam Momo")).toBeNull();
    fireEvent.change(box, { target: { value: "REAL" } });
    expect(screen.getByText("Mango Juice")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "pizza" } });
    expect(screen.getByText(/Nothing matches your search/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show everything" }));
    expect(screen.getByText("Steam Momo")).toBeInTheDocument();
    expect(box).toHaveValue("");
  });

  it("filters by category with buttons that say which one is picked", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, grid()])} products={ITEMS} />);
    fireEvent.click(screen.getByRole("button", { name: "Drinks" }));
    expect(screen.getByRole("button", { name: "Drinks" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Lassi")).toBeInTheDocument();
    expect(screen.queryByText("Steam Momo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText("Steam Momo")).toBeInTheDocument();
  });

  it("leaves out the search box and category buttons when the owner turns them off", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, grid({ search: false, filters: false })])} products={ITEMS} />);
    expect(screen.queryByRole("searchbox", { name: "Search Shop all" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Categories" })).toBeNull();
  });

  it("is left out when there are no items yet", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, grid()])} products={[]} />);
    expect(screen.queryByRole("heading", { name: "Shop all" })).toBeNull();
  });
});

describe("SiteRenderer category tiles", () => {
  it("pick a category in the item list, and say how to see everything when the buttons are off", () => {
    const site = siteWith([
      { type: "hero", heading: "Hi" },
      { type: "categoryTiles", heading: "Browse" },
      { type: "productGrid", heading: "Shop all", filters: false },
    ]);
    render(<SiteRenderer site={site} products={ITEMS} />);
    const tile = screen.getByRole("link", { name: /^Drinks/ });
    expect(tile).toHaveAttribute("href", "#menu");
    expect(tile).toHaveTextContent("2 items");
    fireEvent.click(tile);
    expect(screen.getByText(/Showing Drinks/)).toBeInTheDocument();
    expect(screen.queryByText("Steam Momo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(screen.getByText("Steam Momo")).toBeInTheDocument();
  });

  it("jump to the category in the plain list when there is no item-list section", () => {
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, { type: "categoryTiles", heading: "Browse" }])} products={ITEMS} />);
    const tile = screen.getByRole("link", { name: /^Drinks/ });
    const target = document.querySelector(tile.getAttribute("href"));
    expect(target).not.toBeNull();
    expect(target).toHaveTextContent("Mango Juice");
  });

  it("are left out when no item has a category", () => {
    const plain = ITEMS.map((p) => ({ ...p, category: "" }));
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }, { type: "categoryTiles", heading: "Browse" }])} products={plain} />);
    expect(screen.queryByRole("heading", { name: "Browse" })).toBeNull();
  });
});

describe("SiteRenderer offer banner", () => {
  it("draws the offer and its button, and never a photo from outside our storage", () => {
    const outside = "https://tracker.example.com/pixel.png";
    const { container } = render(
      <SiteRenderer
        site={siteWith([
          { type: "hero", heading: "Hi" },
          { type: "promoBanner", heading: "Festival offer", text: "Write your offer", buttonText: "See menu", buttonLink: "#menu", imageUrl: outside },
        ])}
        products={ITEMS}
      />
    );
    expect(screen.getByRole("heading", { name: "Festival offer" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See menu" })).toHaveAttribute("href", "#menu");
    expect(container.querySelector(`img[src="${outside}"]`)).toBeNull();
  });
});
