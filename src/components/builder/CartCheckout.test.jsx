import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import CartCheckout from "./CartCheckout.jsx";

function open(payments, onPlaceOrder = vi.fn(async () => ({ ok: true, paying: true }))) {
  render(<CartCheckout lines={[{ id: "p1", name: "Bag", price: 100, qty: 1 }]} total={100} theme={{ primaryColor: "#112233" }} whatsapp=""
    payments={payments} onChangeQty={() => {}} onClose={() => {}} onPlaceOrder={onPlaceOrder} onDone={() => {}} />);
  return onPlaceOrder;
}
function fill() {
  fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Test" } });
  fireEvent.change(screen.getByPlaceholderText(/Phone number/), { target: { value: "9800000001" } });
  fireEvent.change(screen.getByPlaceholderText("Delivery address"), { target: { value: "Test Street" } });
}

describe("CartCheckout payment", () => {
  it("is cash on delivery when nothing is set up", () => {
    open(undefined);
    expect(screen.getByText("Payment: cash on delivery")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("asks for payment first, and never says the order is placed", async () => {
    const place = open({ cod: false, qr: true });
    fill();
    fireEvent.click(screen.getByRole("button", { name: /Continue to payment/ }));
    await waitFor(() => expect(place).toHaveBeenCalledWith(expect.objectContaining({ payment: "qr" })));
    expect(screen.queryByText("Order placed")).toBeNull();
  });

  it("lets the customer choose when the shop offers both", async () => {
    const place = open({ cod: true, qr: true });
    fill();
    fireEvent.click(screen.getByRole("radio", { name: "Cash on delivery" }));
    fireEvent.click(screen.getByRole("button", { name: /Place order/ }));
    await waitFor(() => expect(place).toHaveBeenCalledWith(expect.objectContaining({ payment: "cod" })));
  });
});
