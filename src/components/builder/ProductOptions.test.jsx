import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SiteRenderer from "./SiteRenderer.jsx";

const site = { industry: "store", brand: { name: "Test Boutique" }, theme: { primaryColor: "#112233", fontStyle: "modern" }, sections: [], contact: {} };
const kurta = { id: "p1", name: "Kurta", price: 2000, category: "", description: "", in_stock: true,
  size_chart: [{ size: "S", chest: 34 }, { size: "M", chest: 38 }],
  options: [{ id: "s-red", size: "S", colour: "Red", left: 0 }, { id: "m-red", size: "M", colour: "Red", left: 2 }, { id: "s-blue", size: "S", colour: "Blue", left: 5 }] };
const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => localStorage.clear());

describe("Sizes and colours on a website", () => {
  it("adds nothing until a size and colour are chosen, stops at what is left, and orders that size", async () => {
    const place = vi.fn(async () => ({ ok: true, orderNo: 1, total: 4000 }));
    render(<SiteRenderer site={site} products={[kurta]} onPlaceOrder={place} />);
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
    press("Red");
    expect(screen.getByRole("button", { name: "S" })).toBeDisabled();
    press("M");
    expect(screen.getByText("Only 2 left")).toBeInTheDocument();
    press("Add");
    press("Add one");
    expect(screen.getByRole("button", { name: "Add one" })).toBeDisabled();
    press(/View cart/);
    expect(screen.getByText("Kurta (M, Red)")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Test" } });
    fireEvent.change(screen.getByPlaceholderText(/Phone number/), { target: { value: "9800000001" } });
    fireEvent.change(screen.getByPlaceholderText("Delivery address"), { target: { value: "Test Street" } });
    press(/Continue to WhatsApp/);
    await waitFor(() => expect(place).toHaveBeenCalledWith(expect.objectContaining({ items: [{ product_id: "p1", quantity: 2, variant_id: "m-red" }] })));
  });

  it("suggests a size from the shop's chart and says when it is sold out", () => {
    render(<SiteRenderer site={site} products={[kurta]} onPlaceOrder={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Chest or bust/), { target: { value: "36" } });
    press("Choose M");
    expect(screen.getByRole("button", { name: "M" })).toHaveAttribute("aria-pressed", "true");
    press("M");
    press("Red");
    fireEvent.change(screen.getByLabelText(/Chest or bust/), { target: { value: "33" } });
    expect(screen.getByText(/but it is sold out/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Chest or bust/), { target: { value: "60" } });
    expect(screen.getByText(/larger than every size/)).toBeInTheDocument();
  });

  it("shows an item with no pieces left as sold out", () => {
    render(<SiteRenderer site={site} products={[{ ...kurta, options: [{ id: "x", size: "M", colour: "", left: 0 }] }]} onPlaceOrder={vi.fn()} />);
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
  });
});
