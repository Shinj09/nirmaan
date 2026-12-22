import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

// Photo uploads are faked: this test never contacts a server.
vi.mock("../../utils/imageUpload.js", () => ({ uploadBusinessImage: vi.fn(), validateImageFile: vi.fn(() => "") }));

import SectionFields from "./SectionFields.jsx";

// Holds one section the way the website editor does, so typing really changes it.
function Harness({ start, onChange, hasProducts = true }) {
  const [s, setS] = useState(start);
  const setSection = (_i, field, value) => {
    setS((old) => {
      const next = { ...old, [field]: value };
      onChange(next);
      return next;
    });
  };
  return <SectionFields s={s} i={0} setSection={setSection} businessId="b1" hasProducts={hasProducts} />;
}

describe("shop section fields in the website editor", () => {
  it("edits the item list's heading, intro and switches", () => {
    const onChange = vi.fn();
    render(<Harness start={{ type: "productGrid", heading: "Shop all", intro: "", search: true, filters: true }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Intro (optional)"), { target: { value: "Fresh every day" } });
    fireEvent.click(screen.getByLabelText("Show a search box"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ intro: "Fresh every day", search: false, filters: true }));
  });

  it("offers a jump to the products only when the business has items", () => {
    const banner = { type: "promoBanner", heading: "Offer", text: "", buttonText: "See all", buttonLink: "#menu", imageUrl: "" };
    const { unmount } = render(<Harness start={{ ...banner, buttonLink: "#contact" }} onChange={vi.fn()} hasProducts={false} />);
    expect(screen.queryByRole("option", { name: "Go to your menu or products" })).toBeNull();
    unmount();
    render(<Harness start={{ ...banner, buttonLink: "#contact" }} onChange={vi.fn()} hasProducts />);
    expect(screen.getByRole("option", { name: "Go to your menu or products" })).toBeInTheDocument();
  });

  it("keeps a saved jump to the products, and hides the button settings when there is no button text", () => {
    const onChange = vi.fn();
    render(
      <Harness
        start={{ type: "promoBanner", heading: "Offer", text: "", buttonText: "See all", buttonLink: "#menu", imageUrl: "" }}
        onChange={onChange}
        hasProducts={false}
      />
    );
    expect(screen.getByRole("combobox")).toHaveValue("products");
    fireEvent.change(screen.getByLabelText(/^Button text/), { target: { value: "" } });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ buttonText: "", buttonLink: "#menu" }));
  });

  it("explains where the category tiles come from", () => {
    render(<Harness start={{ type: "categoryTiles", heading: "Browse" }} onChange={vi.fn()} />);
    expect(screen.getByText(/One tile for each category on your Menu page/)).toBeInTheDocument();
    expect(screen.getByLabelText("Heading")).toHaveValue("Browse");
  });
});
