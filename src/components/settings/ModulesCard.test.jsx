import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const rpc = vi.fn();
const site = { sections: [{ type: "hero", heading: "Welcome", buttonText: "Order on WhatsApp" }] };
vi.mock("../../lib/supabase.js", () => ({
  supabase: { rpc: (...a) => rpc(...a), from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { config: site } }) }) }) }) },
}));
const gap = vi.fn();
vi.mock("../../lib/botGap.js", () => ({ botGap: (...a) => gap(...a) }));
const { default: ModulesCard } = await import("./ModulesCard.jsx");
const shop = { id: "b1", industry_id: "shop", modules: { "commerce.orders": false } };
const show = (role, onChanged = vi.fn(), business = shop) => render(<MemoryRouter><ModulesCard business={business} role={role} onChanged={onChanged} /></MemoryRouter>);
beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe("What you use", () => {
  it("shows the state and lets the owner switch", async () => {
    rpc.mockResolvedValue({ error: null });
    const onChanged = vi.fn();
    show("owner", onChanged);
    const orders = screen.getByRole("switch", { name: "Online orders" });
    expect(orders.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(orders);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith("set_module", { p_business_id: "b1", p_module: "commerce.orders", p_on: true });
  });
  it("shows the reason when the database refuses", async () => {
    rpc.mockResolvedValue({ error: { message: "Open orders: 2. Finish or cancel them first." } });
    const onChanged = vi.fn();
    show("owner", onChanged);
    fireEvent.click(screen.getByRole("switch", { name: "Sizes, colours and stock" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Open orders: 2");
    expect(onChanged).not.toHaveBeenCalled();
  });
  it("names the words on the website that no longer fit, only while the part is off", async () => {
    show("owner");
    expect((await screen.findByText(/Order on WhatsApp/)).textContent).toContain("online orders");
    cleanup();
    show("owner", vi.fn(), { ...shop, modules: {} });
    await Promise.resolve();
    expect(screen.queryByText(/still promises/)).toBeNull();
  });
  it("says why visitors do not see a chat bot that is on", async () => {
    gap.mockResolvedValue({ text: "Add an item first: it answers from your item list.", to: "/menu", link: "Add an item" });
    show("owner");
    expect(gap).not.toHaveBeenCalled(); // it is off here
    cleanup();
    show("owner", vi.fn(), { ...shop, modules: { "commerce.bot": true } });
    expect((await screen.findByRole("link", { name: "Add an item" })).getAttribute("href")).toBe("/menu");
  });
  it("is read only for an admin", () => {
    show("admin");
    for (const s of screen.getAllByRole("switch")) expect(/** @type {HTMLButtonElement} */ (s).disabled).toBe(true);
  });
});
