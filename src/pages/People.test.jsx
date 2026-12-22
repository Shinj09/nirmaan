import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";

// Supabase is faked: this test never contacts a server. The people below are FAKE fixtures.
const { fake } = vi.hoisted(() => {
  const rows = [];
  const createSignedUrls = vi.fn();
  const query = { select: () => query, eq: () => query, order: () => query, limit: async () => ({ data: rows, error: null }) };
  const supabase = {
    from: vi.fn(() => query),
    rpc: vi.fn(async () => ({ data: [], error: null })),
    storage: { from: vi.fn(() => ({ createSignedUrls })) },
  };
  return { fake: { rows, createSignedUrls, supabase } };
});
vi.mock("../lib/supabase.js", () => ({ supabase: fake.supabase }));

import People from "./People.jsx";

const OLD_LINK = "https://demo.supabase.co/storage/v1/object/public/business-media/b1/old.webp";
const person = (id, full_name, extra = {}) => ({
  id, business_id: "b1", kind: "staff", full_name, position: "", class_name: "", phone: "", active: true, user_id: null,
  photo_path: null, photo_url: null, ...extra,
});

function renderPeople() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={{ business: { id: "b1", business_type: "shop" }, role: "owner" }} />}>
          <Route path="/" element={<People />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fake.rows.splice(0, fake.rows.length,
    person("p1", "Test Private Photo", { photo_path: "b1/new.webp" }),
    person("p2", "Test Old Photo", { photo_url: OLD_LINK }),
    person("p3", "Test No Photo"),
  );
  fake.createSignedUrls.mockResolvedValue({ data: [{ path: "b1/new.webp", signedUrl: "https://demo.test/sign/new", error: null }], error: null });
});

describe("People: staff photos", () => {
  it("shows a private photo through a short-lived link, and an old one by its old link", async () => {
    const { container } = renderPeople();
    await screen.findByText("Test Private Photo");
    await waitFor(() => expect(container.querySelectorAll("img")).toHaveLength(2));
    const sources = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(sources).toEqual(expect.arrayContaining(["https://demo.test/sign/new", OLD_LINK]));
    expect(fake.supabase.storage.from).toHaveBeenCalledWith("staff-photos");
    expect(fake.createSignedUrls).toHaveBeenCalledWith(["b1/new.webp"], 3600);
    expect(screen.getByText("TN")).toBeInTheDocument(); // no photo: their initials
  });
});
