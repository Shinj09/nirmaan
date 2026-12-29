import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SiteRenderer from "./SiteRenderer.jsx";
import { validateSite } from "../../templates/schema.js";
import { sampleRestaurant } from "../../templates/sampleRestaurant.js";

const result = validateSite(structuredClone(sampleRestaurant));
const site = /** @type {any} */ (result).data;
const ITEMS = [{ id: "p1", name: "Momo", price: 150, in_stock: true }, { id: "p2", name: "Juice", price: 120, in_stock: false }];

async function ask(/** @type {any} */ onAsk, /** @type {any} */ onPlaceOrder = vi.fn()) {
  render(<SiteRenderer site={site} products={ITEMS} onPlaceOrder={onPlaceOrder} onAsk={onAsk} />);
  fireEvent.click(screen.getByRole("button", { name: "Ask or order" }));
  const input = await screen.findByLabelText("Your message");
  fireEvent.change(input, { target: { value: "2 momo" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  return { onAsk, onPlaceOrder };
}

describe("the chat bot on a website", () => {
  it("is not there unless the owner switched it on and people can order", () => {
    const { rerender } = render(<SiteRenderer site={site} products={ITEMS} onPlaceOrder={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Ask or order" })).toBeNull();
    rerender(<SiteRenderer site={site} products={ITEMS} onAsk={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Ask or order" })).toBeNull();
  });

  it("shows a salon without orders its booking page, and no cart", async () => {
    render(<SiteRenderer site={site} products={[]} booking={{ href: "/s/glow/book" }} onAsk={vi.fn(async () => ({ reply: "Haircut is Rs. 500.", items: [{ product_id: "p1", quantity: 1 }] }))} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask us" }));
    fireEvent.click(await screen.findByRole("button", { name: "Which services do you have?" }));
    expect(await screen.findByText("Haircut is Rs. 500.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book a time" })).toHaveAttribute("href", "/s/glow/book");
    expect(screen.queryByText("Nothing is ordered yet.")).toBeNull();
  });

  it("fills the cart but orders nothing: the visitor goes to the usual form", async () => {
    const { onPlaceOrder } = await ask(vi.fn(async () => ({ reply: "Two momo added.", items: [{ product_id: "p1", quantity: 2 }, { product_id: "p2", quantity: 1 }, { product_id: "zz", quantity: 1 }] })));
    expect(await screen.findByText("Two momo added.")).toBeInTheDocument();
    expect(screen.getByText("Nothing is ordered yet.")).toBeInTheDocument();
    expect(screen.getByText("2 x Momo")).toBeInTheDocument();
    expect(screen.queryByText(/x Juice/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Check my order · Rs. 300/ }));
    expect(screen.getByPlaceholderText("Your name")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onPlaceOrder).not.toHaveBeenCalled();
  });

  it("gives the question back when the answer fails, and sends the cart next time", async () => {
    const onAsk = vi.fn().mockResolvedValueOnce({ error: "The chat bot is busy. Please try again in a minute." })
      .mockResolvedValueOnce({ reply: "Ok", items: [{ product_id: "p1", quantity: 1 }] }).mockResolvedValue({ reply: "Removed", items: [{ product_id: "p1", quantity: 0 }] });
    await ask(onAsk);
    expect((await screen.findByRole("alert")).textContent).toMatch(/busy/);
    expect(screen.getByLabelText("Your message")).toHaveValue("2 momo");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("1 x Momo");
    fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "no momo" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.queryByText("1 x Momo")).toBeNull());
    expect(onAsk.mock.calls[2][1]).toEqual([{ product_id: "p1", variant_id: undefined, quantity: 1 }]);
    expect(onAsk.mock.calls[2][0].map((/** @type {any} */ m) => m.text)).toEqual(["2 momo", "Ok", "no momo"]);
  });
});
