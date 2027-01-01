import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const rows = [
  { id: "1", kind: "enquiry", name: "Made-up Asha", phone: "9800000000", message: "Do you have this in blue?", status: "new", created_at: "2026-12-30T06:00:00Z" },
  { id: "2", kind: "enquiry", name: "Made-up Bikash", phone: "9800000001", message: "Thank you", status: "closed", created_at: "2026-12-29T06:00:00Z" },
];
vi.mock("../contexts/ShellContext.js", () => ({
  useShell: () => ({ business: { id: "shop", name: "Shop" }, role: "owner", ready: true }),
  useWhileShown: () => () => () => {},
}));
vi.mock("../components/app/AlertsCard.jsx", () => ({ default: () => null }));
vi.mock("../lib/supabase.js", () => {
  const q = /** @type {any} */ ({ then: (/** @type {any} */ ok) => Promise.resolve({ data: rows, error: null }).then(ok) });
  for (const m of ["select", "eq", "order", "limit", "update"]) q[m] = () => q;
  return { supabase: { from: () => q } };
});
const { default: Enquiries } = await import("./Enquiries.jsx");

beforeEach(() => { render(<MemoryRouter><Enquiries /></MemoryRouter>); });
afterEach(cleanup);

it("goes from loading to the open enquiries, and shows closed ones when asked", async () => {
  await screen.findByText("Made-up Asha");
  expect(screen.queryByText("Made-up Bikash")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Closed" }));
  await screen.findByText("Made-up Bikash");
  await waitFor(() => expect(screen.queryByText("Made-up Asha")).toBeNull());
});
