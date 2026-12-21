import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SiteRenderer from "./SiteRenderer.jsx";
import { validateSite } from "../../templates/schema.js";
import { sampleRestaurant } from "../../templates/sampleRestaurant.js";

function siteWith(sections) {
  const result = validateSite({ ...structuredClone(sampleRestaurant), sections });
  if (!result.ok) throw new Error("fixture is invalid: " + result.errors.join(", "));
  return result.data;
}

describe("SiteRenderer", () => {
  it("draws the sample restaurant", () => {
    const { data } = validateSite(structuredClone(sampleRestaurant));
    render(<SiteRenderer site={data} />);
    expect(screen.getAllByText(sampleRestaurant.brand.name).length).toBeGreaterThan(0);
  });

  it("shows HTML typed into a heading as plain text, never as real HTML", () => {
    const evil = '<img src=x onerror="alert(1)">';
    const { container } = render(<SiteRenderer site={siteWith([{ type: "hero", heading: evil }])} />);
    expect(screen.getByText(evil)).toBeInTheDocument();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it("does not draw images from outside our own storage", () => {
    const outside = "https://tracker.example.com/pixel.png";
    const { container } = render(
      <SiteRenderer site={siteWith([{ type: "hero", heading: "Hi", imageUrl: outside }])} />
    );
    expect(container.querySelector(`img[src="${outside}"]`)).toBeNull();
  });

  it("hides the cart when there is no order handler (owner preview)", () => {
    const products = [{ id: "p1", name: "Test Momo", price: 150, category: "", description: "" }];
    render(<SiteRenderer site={siteWith([{ type: "hero", heading: "Hi" }])} products={products} />);
    expect(screen.getByText("Test Momo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add/i })).toBeNull();
  });
});

describe("SiteRenderer social links and buttons", () => {
  function withLinks(contact, theme = {}) {
    const base = structuredClone(sampleRestaurant);
    const result = validateSite({ ...base, theme: { ...base.theme, ...theme }, contact: { ...base.contact, ...contact } });
    if (!result.ok) throw new Error(result.errors.join(", "));
    return result.data;
  }

  it("shows icons only for the links the owner added", () => {
    render(<SiteRenderer site={withLinks({ instagram: "https://www.instagram.com/momo.house" })} />);
    const insta = screen.getAllByRole("link", { name: "Instagram" });
    expect(insta.length).toBe(2); // contact section and footer
    expect(insta[0]).toHaveAttribute("href", "https://www.instagram.com/momo.house");
    expect(insta[0]).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("link", { name: "Facebook" })).toBeNull();
  });

  it("never draws a social link that fails the check, even if it slipped into the data", () => {
    const site = withLinks({});
    site.contact.facebook = "javascript:alert(1)";
    render(<SiteRenderer site={site} />);
    expect(screen.queryByRole("link", { name: "Facebook" })).toBeNull();
  });

  it("draws the main button in the chosen shape", () => {
    const site = withLinks({}, { buttonStyle: "square" });
    render(<SiteRenderer site={site} />);
    const hero = site.sections.find((s) => s.type === "hero");
    expect(screen.getByRole("link", { name: hero.buttonText })).toHaveClass("rounded-none");
  });
});
