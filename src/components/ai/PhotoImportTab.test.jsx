import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// The AI and the database are faked; the items are made up.
const { callBuilder, insert } = vi.hoisted(() => ({ callBuilder: vi.fn(), insert: vi.fn(async (/** @type {any} */ _rows) => ({ error: null })) }));
vi.mock("../../lib/aiBuilderApi.js", () => ({ callBuilder }));
vi.mock("../../lib/supabase.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [{ sort_order: 4 }] }), insert, then: (done) => done({ data: [{ name: "Tea" }] }) };
  return { supabase: { from: () => q } };
});
vi.mock("../../utils/imageUpload.js", () => ({
  validateImageFile: () => "", prepareImageForAi: async () => ({ mime: "image/webp", data: "x" }), uploadBusinessImage: vi.fn(), deleteBusinessImage: vi.fn(),
}));
import PhotoImportTab from "./PhotoImportTab.jsx";

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});

it("turns every line of a menu into its own item with its own price", async () => {
  const item = (name, price) => ({ name, price, category: "Snacks", description: "", photo: 1, kind: "list" });
  callBuilder.mockResolvedValue({ data: { items: [item("Chicken Momo (half)", 120), item("Chicken Momo (full)", 220), item("Tea", 30)] } });
  const added = vi.fn();
  render(<MemoryRouter><PhotoImportTab business={{ id: "b1" }} start={[new File(["x"], "menu.webp", { type: "image/webp" })]} onAdded={added} /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Read my photos" }));
  await screen.findByText("Check your 3 items");
  expect(insert).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^Add 2 / })); // Tea is already on the menu
  await waitFor(() => expect(added).toHaveBeenCalledWith(2));
  expect(insert.mock.calls[0][0]).toEqual([
    { business_id: "b1", name: "Chicken Momo (half)", price: 120, category: "Snacks", description: "", sort_order: 5, image_url: null },
    { business_id: "b1", name: "Chicken Momo (full)", price: 220, category: "Snacks", description: "", sort_order: 6, image_url: null },
  ]);
});
