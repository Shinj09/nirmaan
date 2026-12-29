import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const rpc = vi.fn();
vi.mock("../../lib/supabase.js", () => ({ supabase: { rpc: (...a) => rpc(...a) } }));
const { default: ModulesCard } = await import("./ModulesCard.jsx");
const shop = { id: "b1", industry_id: "shop", modules: { "commerce.orders": false } };
beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe("What you use", () => {
  it("shows the state and lets the owner switch", async () => {
    rpc.mockResolvedValue({ error: null });
    const onChanged = vi.fn();
    render(<ModulesCard business={shop} role="owner" onChanged={onChanged} />);
    const orders = screen.getByRole("switch", { name: "Online orders" });
    expect(orders.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(orders);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith("set_module", { p_business_id: "b1", p_module: "commerce.orders", p_on: true });
  });
  it("shows the reason when the database refuses", async () => {
    rpc.mockResolvedValue({ error: { message: "Open orders: 2. Finish or cancel them first." } });
    const onChanged = vi.fn();
    render(<ModulesCard business={shop} role="owner" onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("switch", { name: "Sizes, colours and stock" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Open orders: 2");
    expect(onChanged).not.toHaveBeenCalled();
  });
  it("is read only for an admin", () => {
    render(<ModulesCard business={shop} role="admin" onChanged={vi.fn()} />);
    for (const s of screen.getAllByRole("switch")) expect(/** @type {HTMLButtonElement} */ (s).disabled).toBe(true);
  });
});
