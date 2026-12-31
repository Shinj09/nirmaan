import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";

// Supabase and photo uploads are faked: this test never contacts a server. The items below are FAKE fixtures.
const { fake } = vi.hoisted(() => {
  const rows = [];
  const calls = { insert: [], update: [], delete: [] };
  const result = { save: { error: null } };
  // A save can be awaited directly, or read back with .select("id").single().
  const saving = () => {
    const done = Promise.resolve({ data: { id: "new1" }, ...result.save });
    return Object.assign(done, { select: () => ({ single: () => done }) });
  };
  const builder = (table) => {
    const q = {
      select: () => q,
      eq: () => q,
      order: () => q,
      insert: (payload) => {
        calls.insert.push(payload);
        return saving();
      },
      update: (payload) => ({
        eq: (_col, id) => {
          calls.update.push({ id, payload });
          return saving();
        },
      }),
      delete: () => ({
        eq: (_col, id) => {
          calls.delete.push(id);
          return Promise.resolve({ error: null });
        },
      }),
      then: (resolve) => resolve({ data: table === "products" ? rows.map((r) => ({ ...r })) : [], error: null }),
    };
    return q;
  };
  const supabase = { from: vi.fn((table) => builder(table)), rpc: vi.fn(async () => ({ data: [], error: null })) };
  const images = {
    uploadBusinessImage: vi.fn(),
    deleteBusinessImage: vi.fn(async () => {}),
    validateImageFile: vi.fn(() => ""),
  };
  return { fake: { rows, calls, result, supabase, images } };
});
vi.mock("../lib/supabase.js", () => ({ supabase: fake.supabase }));
vi.mock("../utils/imageUpload.js", () => fake.images);

import Menu from "./Menu.jsx";

const STORE = "https://demo.supabase.co/storage/v1/object/public/business-media/b1/";
const item = (id, name, extra = {}) => ({
  id, business_id: "b1", name, price: 150, category: "", description: "", image_url: null, gallery: [],
  is_available: true, in_stock: true, compare_at_price: null, brand: "", badge: "", sort_order: 0, ...extra,
});

function renderMenu(role = "owner") {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={{ business: { id: "b1", name: "Test Shop", business_type: "shop" }, role, ready: true }} />}>
          <Route path="/" element={<Menu />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const rowOf = (name) => screen.getByText(name).closest("div.rounded-2xl");
// Labels also hold their hint text, so match the start of the label only.
const openForm = () => fireEvent.click(screen.getByRole("button", { name: /^Add / }));
const field = (start) => screen.getByLabelText(new RegExp("^" + start.replace(/[.()]/g, (c) => "\\" + c)));

let blobs = 0;
beforeEach(() => {
  vi.clearAllMocks();
  fake.calls.insert.length = 0;
  fake.calls.update.length = 0;
  fake.calls.delete.length = 0;
  fake.result.save = { error: null };
  fake.rows.splice(0, fake.rows.length,
    item("p1", "Test Momo", { image_url: STORE + "a.webp", gallery: [STORE + "b.webp"], compare_at_price: 200, badge: "new" }),
    item("p2", "Test Juice", { in_stock: false }),
    item("p3", "Test Secret", { is_available: false }),
  );
  // jsdom has no object URLs for picked files.
  URL.createObjectURL = vi.fn(() => "blob:test-" + ++blobs);
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("Menu page", () => {
  it("tells sold-out and hidden items apart, and marks an item sold out", async () => {
    renderMenu();
    await screen.findByText("Test Momo");
    expect(within(rowOf("Test Juice")).getByText("Sold out")).toBeInTheDocument();
    expect(within(rowOf("Test Juice")).getByRole("button", { name: "Available again" })).toBeInTheDocument();
    expect(within(rowOf("Test Secret")).getByText("Hidden from website")).toBeInTheDocument();
    expect(within(rowOf("Test Momo")).getByText("25% off")).toBeInTheDocument();

    fireEvent.click(within(rowOf("Test Momo")).getByRole("button", { name: "Mark as sold out" }));
    await waitFor(() => expect(fake.calls.update).toHaveLength(1));
    expect(fake.calls.update[0]).toMatchObject({ id: "p1", payload: { in_stock: false } });
    expect(fake.calls.update[0].payload).not.toHaveProperty("is_available");
  });

  it("refuses a was-price that is not above the price, and saves nothing", async () => {
    renderMenu();
    await screen.findByText("Test Momo");
    openForm();
    fireEvent.change(field("Name"), { target: { value: "Test Tea" } });
    fireEvent.change(field("Price in Rs."), { target: { value: "200" } });
    fireEvent.change(field("Was-price"), { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add / }));
    expect(await screen.findByText(/was-price must be higher than the price/)).toBeInTheDocument();
    expect(fake.calls.insert).toHaveLength(0);
  });

  it("uploads new photos in the chosen order: the main one first, the rest as the gallery", async () => {
    fake.images.uploadBusinessImage
      .mockResolvedValueOnce({ url: STORE + "one.webp" })
      .mockResolvedValueOnce({ url: STORE + "two.webp" });
    renderMenu();
    await screen.findByText("Test Momo");
    openForm();
    fireEvent.change(field("Name"), { target: { value: "Test Kurta" } });
    fireEvent.change(field("Price in Rs."), { target: { value: "1999" } });
    fireEvent.change(field("Was-price"), { target: { value: "2499" } });
    expect(screen.getByText("Shows as 20% off.")).toBeInTheDocument();
    fireEvent.change(field("Brand"), { target: { value: "Test Brand" } });
    fireEvent.change(field("Badge"), { target: { value: "limited" } });
    const one = new File(["1"], "one.jpg", { type: "image/jpeg" });
    const two = new File(["2"], "two.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Add photos"), { target: { files: [one, two] } });
    fireEvent.click(screen.getByRole("button", { name: "Make main" })); // the second photo becomes the main one

    fireEvent.click(screen.getByRole("button", { name: /^Add / }));
    await waitFor(() => expect(fake.calls.insert).toHaveLength(1));
    expect(fake.images.uploadBusinessImage.mock.calls.map((c) => c[1])).toEqual([two, one]);
    expect(fake.calls.insert[0]).toMatchObject({
      name: "Test Kurta", price: 1999, compare_at_price: 2499, brand: "Test Brand", badge: "limited",
      image_url: STORE + "one.webp", gallery: [STORE + "two.webp"], business_id: "b1",
    });
    expect(await screen.findByText("Item added.")).toBeInTheDocument();
  });

  it("deletes a removed photo only when the server says nothing else uses it", async () => {
    fake.supabase.rpc.mockResolvedValueOnce({ data: [STORE + "b.webp"], error: null });
    renderMenu();
    await screen.findByText("Test Momo");
    fireEvent.click(within(rowOf("Test Momo")).getByRole("button", { name: "Edit" }));
    expect(screen.getAllByRole("img", { name: /^Photo / })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]); // the gallery photo
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(fake.images.deleteBusinessImage).toHaveBeenCalledTimes(1));
    expect(fake.calls.update[0]).toMatchObject({ id: "p1", payload: { image_url: STORE + "a.webp", gallery: [] } });
    expect(fake.supabase.rpc).toHaveBeenCalledWith("unused_business_images", { p_business_id: "b1", p_candidates: [STORE + "b.webp"] });
    expect(fake.images.deleteBusinessImage).toHaveBeenCalledWith(STORE + "b.webp");
  });

  it("keeps the photos when the server says they are still in use", async () => {
    renderMenu();
    await screen.findByText("Test Momo");
    fireEvent.click(within(rowOf("Test Momo")).getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fake.supabase.rpc).toHaveBeenCalledTimes(1));
    expect(fake.images.deleteBusinessImage).not.toHaveBeenCalled();
  });

  it("keeps a new item hidden until its sizes and pieces are saved", async () => {
    renderMenu();
    await screen.findByText("Test Momo");
    openForm();
    fireEvent.change(field("Name"), { target: { value: "Kurta" } });
    fireEvent.change(field("Price in Rs."), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("Sizes"), { target: { value: "M, L" } });
    fireEvent.click(screen.getByRole("button", { name: "Put in the list" }));
    fireEvent.click(screen.getByRole("button", { name: /^Add product$/ }));
    expect(await screen.findByText(/how many pieces you have of M/)).toBeInTheDocument();
    expect(fake.calls.insert).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Pieces, line 1"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Pieces, line 2"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add product$/ }));
    await screen.findByText("Item added.");
    expect(fake.calls.insert[0].is_available).toBe(false);
    expect(fake.supabase.rpc).toHaveBeenCalledWith("save_variants", { p_product: "new1", p_items: [{ size: "M", colour: "", stock: 3 }, { size: "L", colour: "", stock: 0 }] });
    expect(fake.calls.update).toEqual([{ id: "new1", payload: { is_available: true } }]);
  });

  it("explains a server without the shop update, and removes the photos it just uploaded", async () => {
    fake.result.save = { error: { message: "Could not find the 'in_stock' column of 'products' in the schema cache" } };
    fake.images.uploadBusinessImage.mockResolvedValueOnce({ url: STORE + "new.webp" });
    renderMenu();
    await screen.findByText("Test Momo");
    openForm();
    fireEvent.change(field("Name"), { target: { value: "Test Tea" } });
    fireEvent.change(field("Price in Rs."), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Add photos"), { target: { files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] } });
    fireEvent.click(screen.getByRole("button", { name: /^Add / }));
    expect(await screen.findByText(/not on the server yet/)).toBeInTheDocument();
    expect(fake.images.deleteBusinessImage).toHaveBeenCalledWith(STORE + "new.webp");
  });

  it("shows staff the list, but no form and no buttons", async () => {
    renderMenu("staff");
    await screen.findByText("Test Momo");
    expect(screen.getByText(/Only the owner and admins can add or change items/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Add photos")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Mark as/ })).toBeNull();
  });
});
